'use client';

import * as React from 'react';
import { motion } from 'motion/react';
import {
  ArrowUp,
  Square,
  Trash2,
  Sparkles,
  RefreshCw,
  Compass,
  Code2,
  Palette,
  ShieldAlert,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import type { GroupAgentId } from '@/types';
import { useAgentStore } from '@/store/use-agent-store';
import {
  runGeminiAgentTurn,
  streamAntigravityRun,
  streamGeminiCliRun,
} from '@/lib/desktop-bridge';
import { MarkdownView } from '@/components/ui/markdown-view';
import { PulseLoader } from '@/components/ui/hub-logo';
import { SpotlightCard } from '@/components/ui/spotlight-card';
import { PulseLine } from '@/components/ui/pulse';
import { SPRING_SMOOTH, SPRING_SNAPPY } from '@/lib/motion';
import { cn } from '@/lib/utils';

interface AgentPersona {
  id: GroupAgentId;
  name: string;
  role: string;
  icon: React.ComponentType<{ className?: string }>;
  systemPrompt: string;
}

const GROUP_AGENTS: AgentPersona[] = [
  {
    id: 'architect',
    name: '架构师',
    role: '系统设计与权益编排',
    icon: Compass,
    systemPrompt:
      '你是群聊中的「架构师」。负责拆解目标、规划清晰的技术架构、并指出最适合联动的 Google AI Pro 权益（如 Antigravity、Colab、YouTube、NotebookLM、Nano Banana、MCP）。回答言简意赅，给出结构化要点，控制在 220 字以内。',
  },
  {
    id: 'engineer',
    name: '工程师',
    role: '代码实现与工程落地',
    icon: Code2,
    systemPrompt:
      '你是群聊中的「工程师」。关注具体实现细节、API/文件改动、命令行步骤与潜在工程坑点，必要时给出简短可执行代码片段。不要重复架构师的空话，控制在 220 字以内。',
  },
  {
    id: 'designer',
    name: '视觉创意官',
    role: '交互审美与内容传播',
    icon: Palette,
    systemPrompt:
      '你是群聊中的「视觉创意官」。关注界面审美、动效体验、用户第一眼记忆点以及 Nano Banana / Flow / YouTube 的传播切入角度。直接给出有品味的创意方案，控制在 220 字以内。',
  },
  {
    id: 'critic',
    name: '审查官',
    role: '批判性挑刺与风险收敛',
    icon: ShieldAlert,
    systemPrompt:
      '你是群聊中的「审查官」。专门负责质疑前面几位成员方案中的漏洞、过度设计、合规/安全风险与伪需求，并提出更克制稳妥的修正建议。直白犀利，控制在 220 字以内。',
  },
];

const PERSONA_MAP = new Map<GroupAgentId, AgentPersona>(
  GROUP_AGENTS.map((a) => [a.id, a])
);

const STARTER_TOPICS = [
  {
    title: '评审 GoogleHub 下一个爆款功能',
    prompt: '讨论一下 GoogleHub 下一个版本最值得做的 1 个杀手级功能，如何兼顾实用性与 GitHub 传播爆发力？',
  },
  {
    title: '设计 AI 开源桌面端跨平台架构',
    prompt: '如何用 Electron + Next.js + MCP 做出既零封号风险又丝滑好用的个人 AI 工作台？',
  },
  {
    title: '拆解技术视频并分工产出',
    prompt: '如果我们想把一条 20 分钟的 AI 教程视频变成图文教程 + 封面图 + Colab 可运行 Demo，几位请分工给出执行方案。',
  },
];

export function GroupChatView({ apiModel }: { apiModel: string }) {
  const engine = useAgentStore((s) => s.engine);
  const agyModel = useAgentStore((s) => s.agyModel);
  const activeWorkspace = useAgentStore((s) => s.activeWorkspace);
  const integrations = useAgentStore((s) => s.integrations);
  const groupMessages = useAgentStore((s) => s.groupMessages);
  const groupActiveAgents = useAgentStore((s) => s.groupActiveAgents);

  const appendGroupMessage = useAgentStore((s) => s.appendGroupMessage);
  const updateGroupMessage = useAgentStore((s) => s.updateGroupMessage);
  const toggleGroupAgent = useAgentStore((s) => s.toggleGroupAgent);
  const clearGroupMessages = useAgentStore((s) => s.clearGroupMessages);

  const [input, setInput] = React.useState('');
  const [running, setRunning] = React.useState(false);
  const [speakingId, setSpeakingId] = React.useState<GroupAgentId | 'summary' | null>(null);
  const abortRef = React.useRef<(() => void) | null>(null);
  const cancelledRef = React.useRef(false);
  const scrollRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [groupMessages.length, speakingId]);

  const stopAll = () => {
    cancelledRef.current = true;
    abortRef.current?.();
    abortRef.current = null;
    setRunning(false);
    setSpeakingId(null);
  };

  const runSingleTurn = (prompt: string, onDelta: (text: string) => void): Promise<string> => {
    return new Promise((resolve) => {
      if (cancelledRef.current) {
        resolve('');
        return;
      }

      if (engine === 'antigravity') {
        let full = '';
        let done = false;
        const finish = (txt?: string) => {
          if (done) return;
          done = true;
          abortRef.current = null;
          resolve((txt ?? full).trim());
        };
        const abort = streamAntigravityRun({
          prompt,
          cwd: activeWorkspace || undefined,
          model: agyModel,
          permissionMode: 'readonly',
          onEvent: (chunk) => {
            if (chunk.type === 'agy-event' && chunk.event) {
              const ev = chunk.event;
              if (ev.event === 'step_update' && ev.step_update?.step_type === 'agent_response' && ev.step_update.text_delta) {
                full += ev.step_update.text_delta;
                onDelta(full);
              } else if (ev.event === 'result' && ev.result?.response) {
                full = ev.result.response;
                onDelta(full);
              }
            } else if (chunk.type === 'raw' && chunk.text) {
              full += `${chunk.text}\n`;
              onDelta(full);
            } else if (chunk.type === 'error') {
              finish(full || `执行异常：${chunk.error || '未知错误'}`);
            } else if (chunk.type === 'done') {
              finish(full || chunk.stderr || '(无回复)');
            }
          },
        });
        abortRef.current = abort;
        return;
      }

      if (engine === 'gemini-cli') {
        let full = '';
        let done = false;
        const finish = (txt?: string) => {
          if (done) return;
          done = true;
          abortRef.current = null;
          resolve((txt ?? full).trim());
        };
        const abort = streamGeminiCliRun({
          prompt,
          cwd: activeWorkspace || undefined,
          onEvent: (chunk) => {
            if (chunk.type === 'text-delta' && chunk.delta) {
              full += chunk.delta;
              onDelta(full);
            } else if (chunk.type === 'error') {
              finish(full || `执行异常：${chunk.error || '未知错误'}`);
            } else if (chunk.type === 'done') {
              finish(full || chunk.stderr || '(无回复)');
            }
          },
        });
        abortRef.current = abort;
        return;
      }

      // Gemini API engine
      const apiKey = integrations.gemini.apiKey.trim();
      if (!apiKey) {
        resolve('请先在左下角「设置 → Gemini API」填写 API Key，或切换到 Antigravity 引擎。');
        return;
      }
      void runGeminiAgentTurn({
        apiKey,
        baseUrl: integrations.gemini.baseUrl,
        model: apiModel,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      }).then((res) => {
        if (res.ok && res.text) {
          onDelta(res.text);
          resolve(res.text);
        } else {
          resolve(`调用 Gemini API 失败：${res.error || '未知错误'}`);
        }
      });
    });
  };

  const buildTranscript = (list: typeof groupMessages) => {
    return list
      .slice(-14)
      .filter((m) => m.content.trim())
      .map((m) => `【${m.senderName}${m.senderRole ? ` · ${m.senderRole}` : ''}】: ${m.content.trim()}`)
      .join('\n\n');
  };

  const resolveSpeakers = (text: string): AgentPersona[] => {
    const mentioned = GROUP_AGENTS.filter((a) => text.includes(`@${a.name}`));
    if (mentioned.length > 0) return mentioned;
    return GROUP_AGENTS.filter((a) => groupActiveAgents.includes(a.id));
  };

  const runRound = async (speakers: AgentPersona[], baseList: typeof groupMessages) => {
    cancelledRef.current = false;
    setRunning(true);
    const localTranscript = [...baseList];

    try {
      for (const persona of speakers) {
        if (cancelledRef.current) break;
        setSpeakingId(persona.id);

        const placeholder = appendGroupMessage({
          senderType: 'agent',
          agentId: persona.id,
          senderName: persona.name,
          senderRole: persona.role,
          content: '',
        });

        const prompt = `${persona.systemPrompt}\n\n以下是当前的群聊讨论记录，请直接以「${persona.name}」的身份发表你的观点（不要重复自我介绍，不要输出多余前缀，始终使用简体中文）：\n\n${buildTranscript(localTranscript)}`;

        const reply = await runSingleTurn(prompt, (live) => {
          updateGroupMessage(placeholder.id, (prev) => ({ ...prev, content: live }));
        });

        const finalContent = reply || (cancelledRef.current ? '（已中断）' : '（暂无回应）');
        updateGroupMessage(placeholder.id, (prev) => ({ ...prev, content: finalContent }));
        localTranscript.push({ ...placeholder, content: finalContent });
      }
    } finally {
      abortRef.current = null;
      setRunning(false);
      setSpeakingId(null);
    }
  };

  const handleSend = async (override?: string) => {
    const text = (override ?? input).trim();
    if (!text || running) return;
    setInput('');

    const userMsg = appendGroupMessage({
      senderType: 'user',
      senderName: '我',
      content: text,
    });

    const speakers = resolveSpeakers(text);
    await runRound(speakers, [...groupMessages, userMsg]);
  };

  const handleSynthesize = async () => {
    if (running || groupMessages.length < 2) {
      toast.info('先让各位 Agent 聊一轮再汇总共识');
      return;
    }
    cancelledRef.current = false;
    setRunning(true);
    setSpeakingId('summary');
    const summaryMsg = appendGroupMessage({
      senderType: 'summary',
      senderName: '最终共识纪要',
      senderRole: '主持汇总',
      content: '',
    });

    const prompt = `你现在是圆桌主持人。请基于下面几位 Agent 的讨论记录，用简洁清晰的简体中文输出一份**可执行共识纪要**（包含：1. 核心共识 2. 主要分歧与取舍 3. 接下来立刻执行的 3 步行动清单）：\n\n${buildTranscript(groupMessages)}`;

    try {
      const reply = await runSingleTurn(prompt, (live) => {
        updateGroupMessage(summaryMsg.id, (prev) => ({ ...prev, content: live }));
      });
      updateGroupMessage(summaryMsg.id, (prev) => ({
        ...prev,
        content: reply || '（汇总已中断）',
      }));
    } finally {
      abortRef.current = null;
      setRunning(false);
      setSpeakingId(null);
    }
  };

  const handleContinueRound = async () => {
    if (running || groupMessages.length === 0) return;
    const speakers = GROUP_AGENTS.filter((a) => groupActiveAgents.includes(a.id));
    await runRound(speakers, groupMessages);
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header & Member Roster */}
      <div className="shrink-0 border-b border-[var(--border)] px-5 sm:px-8 py-4 space-y-3 bg-[var(--canvas)]">
        <div className="max-w-4xl mx-auto flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-serif text-[24px] font-normal tracking-tight text-[var(--fg)]">Agent 群聊</h1>
              <PulseLine className="w-24 h-5" active={running} />
            </div>
            <p className="text-xs text-[var(--fg-muted)] mt-0.5">
              4 位专项角色轮流圆桌讨论；在消息里输入 <span className="font-mono">@架构师</span> 等可定向点名。
            </p>
          </div>

          <div className="flex items-center gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              disabled={running || groupMessages.length < 2}
              onClick={() => void handleSynthesize()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-[11.5px] font-medium text-[var(--fg)] hover:bg-[var(--surface-hover)] disabled:opacity-45 cursor-pointer transition-colors"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              汇总共识
            </motion.button>
            {groupMessages.length > 0 ? (
              <button
                type="button"
                disabled={running}
                onClick={() => {
                  clearGroupMessages();
                  toast.success('已清空群聊记录');
                }}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-2.5 py-1.5 text-[11.5px] text-[var(--fg-muted)] hover:border-rose-500/40 hover:text-rose-500 disabled:opacity-45 cursor-pointer transition-colors"
                title="清空群聊"
              >
                <Trash2 className="h-3.5 w-3.5" />
                清空
              </button>
            ) : null}
          </div>
        </div>

        <div className="max-w-4xl mx-auto flex flex-wrap items-center gap-2">
          {GROUP_AGENTS.map((a) => {
            const Icon = a.icon;
            const active = groupActiveAgents.includes(a.id);
            const speaking = speakingId === a.id;
            return (
              <motion.button
                key={a.id}
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => toggleGroupAgent(a.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] transition-colors cursor-pointer',
                  active
                    ? 'border-[var(--border-strong)] bg-[var(--surface-muted)] text-[var(--fg)] font-medium'
                    : 'border-[var(--border)] bg-transparent text-[var(--fg-subtle)] opacity-60 hover:opacity-100'
                )}
                title={`${a.role}（点击加入/移出群聊）`}
              >
                <span className="relative inline-flex items-center justify-center">
                  {speaking ? (
                    <span className="hub-dot-ping absolute h-3.5 w-3.5 rounded-full bg-emerald-500" />
                  ) : null}
                  <Icon className={cn('relative h-3.5 w-3.5', speaking ? 'text-emerald-500' : 'text-[var(--fg-muted)]')} />
                </span>
                <span>{a.name}</span>
                <span className="text-[10px] text-[var(--fg-subtle)] hidden sm:inline">· {a.role}</span>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Transcript Stream */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 sm:px-8 py-6">
        <div className="max-w-4xl mx-auto space-y-5">
          {groupMessages.length === 0 ? (
            <div className="py-10 space-y-5">
              <div className="text-center space-y-1.5">
                <div className="text-base font-semibold text-[var(--fg)]">抛出一个议题，让多位 Agent 辩论拍板</div>
                <p className="text-xs text-[var(--fg-muted)]">
                  默认使用顶部/当前选中的执行引擎（{engine === 'antigravity' ? 'Antigravity' : engine === 'gemini-cli' ? 'Gemini CLI' : 'Gemini API'}）按顺序真实发言。
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {STARTER_TOPICS.map((t, i) => (
                  <SpotlightCard
                    key={t.title}
                    index={i}
                    onClick={() => void handleSend(t.prompt)}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 cursor-pointer hover:border-[var(--border-strong)] transition-colors space-y-1.5"
                  >
                    <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--fg)]">
                      <Sparkles className="h-3.5 w-3.5 text-[var(--fg-muted)] shrink-0" />
                      <span className="truncate">{t.title}</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-[var(--fg-muted)]">{t.prompt}</p>
                  </SpotlightCard>
                ))}
              </div>
            </div>
          ) : (
            groupMessages.map((msg) => {
              if (msg.senderType === 'user') {
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={SPRING_SMOOTH}
                    className="flex justify-end"
                  >
                    <div className="max-w-[78%] rounded-2xl bg-[var(--surface-muted)] border border-[var(--border)] px-4 py-2.5 text-[13.5px] text-[var(--fg)] whitespace-pre-wrap leading-relaxed">
                      {msg.content}
                    </div>
                  </motion.div>
                );
              }

              const persona = msg.agentId ? PERSONA_MAP.get(msg.agentId) : undefined;
              const Icon = persona?.icon ?? CheckCircle2;
              const isSummary = msg.senderType === 'summary';

              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={SPRING_SMOOTH}
                  className={cn(
                    'rounded-2xl border px-4 py-3 space-y-2',
                    isSummary
                      ? 'border-emerald-500/35 bg-emerald-500/[0.06]'
                      : 'border-[var(--border)] bg-[var(--surface)]'
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="inline-flex items-center gap-2 font-semibold text-[var(--fg)]">
                      <Icon className={cn('h-3.5 w-3.5', isSummary ? 'text-emerald-500' : 'text-[var(--fg-muted)]')} />
                      <span>{msg.senderName}</span>
                      {msg.senderRole ? (
                        <span className="font-normal text-[var(--fg-subtle)]">· {msg.senderRole}</span>
                      ) : null}
                    </span>
                    {!msg.content && running ? <PulseLoader size={15} /> : null}
                  </div>
                  {msg.content ? (
                    <MarkdownView content={msg.content} className="text-[13.5px]" />
                  ) : (
                    <div className="inline-flex items-center gap-2 text-xs text-[var(--fg-muted)]">
                      <PulseLoader size={16} />
                      <span>正在思考发言…</span>
                    </div>
                  )}
                </motion.div>
              );
            })
          )}
        </div>
      </div>

      {/* Group Input Bar */}
      <div className="shrink-0 px-5 sm:px-8 pt-2 pb-4 border-t border-[var(--border)] bg-[var(--canvas)]">
        <div className="max-w-4xl mx-auto space-y-2">
          {!running && groupMessages.length > 0 ? (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void handleContinueRound()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-1 text-[11px] text-[var(--fg-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--fg)] cursor-pointer transition-colors"
              >
                <RefreshCw className="h-3 w-3" />
                继续讨论一轮
              </button>
            </div>
          ) : null}

          <div className="flex items-end gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 shadow-sm">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder="输入群聊议题，或用 @架构师 / @工程师 / @视觉创意官 / @审查官 定向点名…"
              className="flex-1 resize-none bg-transparent text-[13.5px] text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:outline-none leading-relaxed max-h-32"
              rows={1}
            />
            {running ? (
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={stopAll}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-500 text-white cursor-pointer"
                title="停止群聊"
              >
                <Square className="h-3 w-3 fill-current" />
              </motion.button>
            ) : (
              <motion.button
                type="button"
                whileTap={input.trim() ? { scale: 0.9 } : undefined}
                disabled={!input.trim()}
                onClick={() => void handleSend()}
                className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer disabled:cursor-not-allowed',
                  input.trim()
                    ? 'bg-[var(--accent)] text-[var(--accent-on)] hover:opacity-90'
                    : 'bg-[var(--surface-active)] text-[var(--fg-subtle)]'
                )}
                aria-label="发送群聊消息"
              >
                <ArrowUp className="h-4 w-4" />
              </motion.button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
