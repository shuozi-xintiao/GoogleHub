'use client';

import * as React from 'react';
import {
  Image as ImageIcon,
  PlaySquare,
  Cpu,
  BookOpen,
  Film,
  Terminal,
} from 'lucide-react';
import type { AgentToolStep, AutomatedTask } from '@/types';
import { useAgentStore } from '@/store/use-agent-store';
import { runOrchestratorAgent } from '@/lib/agent/orchestrator';
import {
  buildAutoPerkPrompt,
  extractHubActions,
  materializeHubActions,
} from '@/lib/agent/perk-router';
import {
  detectLocalEngines,
  fetchAgyModels,
  fetchAgyUsage,
  isElectronDesktop,
  streamAntigravityRun,
  streamGeminiCliRun,
} from '@/lib/desktop-bridge';
import { AgentSidebar } from '@/components/agent/agent-sidebar';
import { AgentComposer } from '@/components/agent/agent-composer';
import { AgentMessage } from '@/components/agent/agent-message';
import { CompanionPanel } from '@/components/agent/companion-panel';
import { PerksView } from '@/components/agent/perks-view';
import { AutomationsView } from '@/components/agent/automations-view';
import { ArtifactsView } from '@/components/agent/artifacts-view';
import { SettingsModal } from '@/components/agent/settings-modal';

const QUICK_CAPABILITY_PILLS = [
  { label: 'Nano Banana 生图', icon: ImageIcon, prompt: '/生图 极简高质感 16:9 科技封面海报，柔和蓝紫光线，干净无杂字' },
  { label: 'YouTube 解析', icon: PlaySquare, prompt: '/看视频 请帮我解析这个 YouTube 视频的核心架构与关键步骤：' },
  { label: 'Colab GPU', icon: Cpu, prompt: '/Colab 生成一个检查 GPU 型号并演示 Gemini API 批量处理的 Notebook' },
  { label: 'NotebookLM', icon: BookOpen, prompt: '/调研播客 整理「如何充分发挥 Google AI Pro 全家桶效率」的研究笔记与播客提纲' },
  { label: 'Flow 视频', icon: Film, prompt: '为一款极简 AI 桌面助手设计一段 10 秒 Flow/Veo 宣传片分镜 Prompt 并在右侧打开 Flow' },
  { label: '本地代码', icon: Terminal, prompt: '/写代码 查看当前工作区目录结构并总结核心模块' },
];

export default function AgentWorkspacePage() {
  const hasHydrated = useAgentStore((s) => s.hasHydrated);
  const activeNav = useAgentStore((s) => s.activeNav);
  const engine = useAgentStore((s) => s.engine);
  const agyModel = useAgentStore((s) => s.agyModel);
  const agentMode = useAgentStore((s) => s.agentMode);
  const autoSelectPerks = useAgentStore((s) => s.autoSelectPerks);
  const permissionMode = useAgentStore((s) => s.permissionMode);
  const activeWorkspace = useAgentStore((s) => s.activeWorkspace);
  const sessions = useAgentStore((s) => s.sessions);
  const activeSessionId = useAgentStore((s) => s.activeSessionId);
  const integrations = useAgentStore((s) => s.integrations);

  const setActiveNav = useAgentStore((s) => s.setActiveNav);
  const setEngine = useAgentStore((s) => s.setEngine);
  const setDetectedEngines = useAgentStore((s) => s.setDetectedEngines);
  const setAgyModels = useAgentStore((s) => s.setAgyModels);
  const setAgyUsage = useAgentStore((s) => s.setAgyUsage);
  const setSessionAgyConversationId = useAgentStore((s) => s.setSessionAgyConversationId);
  const createSession = useAgentStore((s) => s.createSession);
  const appendMessage = useAgentStore((s) => s.appendMessage);
  const updateMessage = useAgentStore((s) => s.updateMessage);
  const markAutomatedTaskRun = useAgentStore((s) => s.markAutomatedTaskRun);
  const recordPerkUsage = useAgentStore((s) => s.recordPerkUsage);
  const openCompanion = useAgentStore((s) => s.openCompanion);

  const [input, setInput] = React.useState('');
  const [apiModel, setApiModel] = React.useState('gemini-2.5-pro');
  const [loading, setLoading] = React.useState(false);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const abortRef = React.useRef<(() => void) | null>(null);

  React.useEffect(() => {
    if (hasHydrated) {
      setApiModel(integrations.gemini.defaultModel || 'gemini-2.5-pro');
    }
  }, [hasHydrated, integrations.gemini.defaultModel]);

  // Auto-detect local Antigravity (agy.exe), Gemini CLI, gh, git, models & live usage
  React.useEffect(() => {
    if (!hasHydrated || !isElectronDesktop()) return;
    void (async () => {
      const detected = await detectLocalEngines();
      setDetectedEngines(detected);
      if (detected?.agy.installed) {
        const [models, usage] = await Promise.all([fetchAgyModels(), fetchAgyUsage()]);
        if (models.length) setAgyModels(models);
        if (usage.length) setAgyUsage(usage);
      } else if (engine === 'antigravity') {
        setEngine('gemini-api');
      }
    })();
  }, [hasHydrated, engine, setEngine, setDetectedEngines, setAgyModels, setAgyUsage]);

  const activeSession = React.useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId]
  );

  const messages = activeSession?.messages ?? [];

  React.useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length, loading]);

  const handleStop = () => {
    abortRef.current?.();
    abortRef.current = null;
    setLoading(false);
  };

  const handleSend = async (overrideText?: string, forceNewSession?: boolean) => {
    const text = (overrideText ?? input).trim();
    if (!text || loading) return;

    const targetSession =
      forceNewSession || !activeSession ? createSession(text.slice(0, 26)) : activeSession;
    const historySnapshot = forceNewSession ? [] : targetSession.messages;

    setActiveNav('chat');
    setInput('');
    appendMessage(targetSession.id, { role: 'user', content: text });
    const assistantMsg = appendMessage(targetSession.id, {
      role: 'assistant',
      content: '',
      steps: [],
      artifacts: [],
      model: engine === 'antigravity' ? agyModel : engine === 'gemini-cli' ? 'gemini-cli' : apiModel,
    });

    setLoading(true);

    // ===== Engine 1: Direct Local Antigravity (agy.exe) =====
    if (engine === 'antigravity') {
      recordPerkUsage('local-dev');
      recordPerkUsage('gemini');

      let streamedText = '';
      const liveSteps: AgentToolStep[] = [];
      let doneHandled = false;

      const finishOnce = (finalRaw?: string) => {
        if (doneHandled) return;
        doneHandled = true;
        abortRef.current = null;
        setLoading(false);

        const rawToParse = finalRaw ?? streamedText;
        if (autoSelectPerks && rawToParse) {
          const { cleanText, actions } = extractHubActions(rawToParse);
          updateMessage(targetSession.id, assistantMsg.id, (prev) => ({
            ...prev,
            content: cleanText || prev.content,
          }));
          if (actions.length > 0) {
            void materializeHubActions(actions, {
              activeWorkspace,
              autoOpenCompanion: integrations.autoOpenCompanion,
              onOpenCompanion: (url, title) => openCompanion(url, title),
            }).then((mat) => {
              for (const pid of mat.usedPerkIds) recordPerkUsage(pid);
              updateMessage(targetSession.id, assistantMsg.id, (prev) => ({
                ...prev,
                artifacts: [...(prev.artifacts ?? []), ...mat.artifacts],
                steps: [...(prev.steps ?? []), ...mat.steps],
              }));
            });
          }
        }

        void fetchAgyUsage().then((u) => {
          if (u.length) setAgyUsage(u);
        });
      };

      const isFirstTurn = forceNewSession || !targetSession.agyConversationId;
      const promptToSend = autoSelectPerks
        ? buildAutoPerkPrompt({
            userText: text,
            isFirstTurn,
            activeWorkspace,
            agentMode,
            mcpServers: integrations.mcpServers,
          })
        : text;

      const abort = streamAntigravityRun({
        prompt: promptToSend,
        cwd: activeWorkspace || undefined,
        model: agyModel,
        conversationId: forceNewSession ? undefined : targetSession.agyConversationId,
        permissionMode,
        onEvent: (chunk) => {
          if (chunk.type === 'agy-event' && chunk.event) {
            const ev = chunk.event;
            if (ev.event === 'init' && ev.conversation_id) {
              setSessionAgyConversationId(targetSession.id, ev.conversation_id);
            }
            if (ev.event === 'step_update' && ev.step_update) {
              const su = ev.step_update;
              if (su.step_type === 'agent_response' && su.text_delta) {
                streamedText += su.text_delta;
                const display = autoSelectPerks
                  ? extractHubActions(streamedText).cleanText
                  : streamedText;
                updateMessage(targetSession.id, assistantMsg.id, (prev) => ({
                  ...prev,
                  content: display,
                }));
              } else if (su.step_type && su.step_type !== 'user_input' && su.step_type !== 'agent_response') {
                const sid = `agy-step-${su.step_index ?? liveSteps.length}`;
                const nextStep: AgentToolStep = {
                  id: sid,
                  toolName: su.tool_name || su.step_type,
                  perkId: su.tool_name?.includes('image') ? 'nano-banana' : 'local-dev',
                  title: su.tool_name || su.step_type,
                  status: su.state === 'DONE' ? 'done' : su.state === 'ERROR' ? 'error' : 'running',
                  summary: su.summary || (su.state === 'DONE' ? '已完成' : '执行中…'),
                  durationMs: su.duration_seconds ? Math.round(su.duration_seconds * 1000) : undefined,
                };
                const idx = liveSteps.findIndex((s) => s.id === sid);
                if (idx >= 0) liveSteps[idx] = nextStep;
                else liveSteps.push(nextStep);
                updateMessage(targetSession.id, assistantMsg.id, (prev) => ({
                  ...prev,
                  steps: [...liveSteps],
                }));
              }
            }
            if (ev.event === 'result' && ev.result) {
              if (ev.result.conversation_id) {
                setSessionAgyConversationId(targetSession.id, ev.result.conversation_id);
              }
              const finalText = (ev.result.response || streamedText || '').trim();
              streamedText = finalText;
              const display = autoSelectPerks
                ? extractHubActions(finalText).cleanText
                : finalText;
              updateMessage(targetSession.id, assistantMsg.id, (prev) => ({
                ...prev,
                content: display || (ev.result?.status === 'SUCCESS' ? '已完成。' : `状态：${ev.result?.status}`),
              }));
            }
          } else if (chunk.type === 'raw' && chunk.text) {
            streamedText += `${chunk.text}\n`;
            const display = autoSelectPerks ? extractHubActions(streamedText).cleanText : streamedText;
            updateMessage(targetSession.id, assistantMsg.id, (prev) => ({
              ...prev,
              content: display,
            }));
          } else if (chunk.type === 'error') {
            updateMessage(targetSession.id, assistantMsg.id, (prev) => ({
              ...prev,
              content: prev.content || `调用 Antigravity 失败：${chunk.error || '未知错误'}`,
            }));
            finishOnce();
          } else if (chunk.type === 'done') {
            if (!streamedText && chunk.stderr) {
              updateMessage(targetSession.id, assistantMsg.id, (prev) => ({
                ...prev,
                content: prev.content || chunk.stderr || '执行结束',
              }));
            }
            finishOnce(streamedText);
          }
        },
      });

      abortRef.current = abort;
      return;
    }

    // ===== Engine 2: Direct Local Gemini CLI =====
    if (engine === 'gemini-cli') {
      recordPerkUsage('local-dev');
      let streamedText = '';
      const cliPrompt = autoSelectPerks
        ? buildAutoPerkPrompt({
            userText: text,
            isFirstTurn: true,
            activeWorkspace,
            agentMode,
            mcpServers: integrations.mcpServers,
          })
        : text;
      const abort = streamGeminiCliRun({
        prompt: cliPrompt,
        cwd: activeWorkspace || undefined,
        onEvent: (chunk) => {
          if (chunk.type === 'text-delta' && chunk.delta) {
            streamedText += chunk.delta;
            const display = autoSelectPerks
              ? extractHubActions(streamedText).cleanText
              : streamedText;
            updateMessage(targetSession.id, assistantMsg.id, (prev) => ({
              ...prev,
              content: display,
            }));
          } else if (chunk.type === 'error') {
            updateMessage(targetSession.id, assistantMsg.id, (prev) => ({
              ...prev,
              content: prev.content || `调用 Gemini CLI 失败：${chunk.error || '未知错误'}`,
            }));
            abortRef.current = null;
            setLoading(false);
          } else if (chunk.type === 'done') {
            if (autoSelectPerks && streamedText) {
              const { cleanText, actions } = extractHubActions(streamedText);
              updateMessage(targetSession.id, assistantMsg.id, (prev) => ({
                ...prev,
                content: cleanText || prev.content,
              }));
              if (actions.length > 0) {
                void materializeHubActions(actions, {
                  activeWorkspace,
                  autoOpenCompanion: integrations.autoOpenCompanion,
                  onOpenCompanion: (url, title) => openCompanion(url, title),
                }).then((mat) => {
                  for (const pid of mat.usedPerkIds) recordPerkUsage(pid);
                  updateMessage(targetSession.id, assistantMsg.id, (prev) => ({
                    ...prev,
                    artifacts: [...(prev.artifacts ?? []), ...mat.artifacts],
                    steps: [...(prev.steps ?? []), ...mat.steps],
                  }));
                });
              }
            } else if (!streamedText && chunk.stderr) {
              updateMessage(targetSession.id, assistantMsg.id, (prev) => ({
                ...prev,
                content: prev.content || chunk.stderr || '执行结束',
              }));
            }
            abortRef.current = null;
            setLoading(false);
          }
        },
      });
      abortRef.current = abort;
      return;
    }

    // ===== Engine 3: Gemini API Orchestrator (with all 8 tools) =====
    try {
      const result = await runOrchestratorAgent({
        history: historySnapshot,
        userText: text,
        model: apiModel,
        agentMode,
        autoSelectPerks,
        permissionMode,
        activeWorkspace,
        integrations,
        callbacks: {
          onStepUpdate: (steps) => {
            updateMessage(targetSession.id, assistantMsg.id, (prev) => ({ ...prev, steps }));
          },
          onArtifact: (artifact) => {
            updateMessage(targetSession.id, assistantMsg.id, (prev) => ({
              ...prev,
              artifacts: [...(prev.artifacts ?? []), artifact],
            }));
          },
          onPerkUsed: (perkId) => recordPerkUsage(perkId),
          onOpenCompanion: (url, title) => openCompanion(url, title),
        },
      });

      updateMessage(targetSession.id, assistantMsg.id, (prev) => ({
        ...prev,
        content: result.text,
        steps: result.steps,
        artifacts: prev.artifacts?.length ? prev.artifacts : result.artifacts,
        model: result.model,
      }));
    } finally {
      setLoading(false);
    }
  };

  const handleRunAutomation = (task: AutomatedTask) => {
    markAutomatedTaskRun(task.id);
    void handleSend(task.prompt, true);
  };

  return (
    <div className="flex flex-1 min-h-0 h-full overflow-hidden">
      <AgentSidebar />

      <main className="flex-1 min-w-0 h-full flex overflow-hidden rounded-tl-2xl border-t border-l border-[var(--border)] bg-[var(--canvas)] transition-colors duration-200">
        <div className="flex-1 min-w-0 flex flex-col h-full">
          {activeNav === 'perks' ? (
            <PerksView
              onTryPrompt={(p) => {
                setActiveNav('chat');
                setInput(p);
                void handleSend(p, true);
              }}
            />
          ) : activeNav === 'automations' ? (
            <AutomationsView onRunTask={handleRunAutomation} />
          ) : activeNav === 'artifacts' ? (
            <ArtifactsView />
          ) : messages.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center px-6 pb-10 overflow-y-auto">
              <div className="w-full max-w-[700px] space-y-6">
                <div className="flex items-center justify-center">
                  <h1 className="text-[28px] font-semibold tracking-tight text-[var(--fg)]">
                    我们今天要做什么？
                  </h1>
                </div>

                <AgentComposer
                  value={input}
                  onChange={setInput}
                  onSend={(t) => void handleSend(t)}
                  onStop={handleStop}
                  loading={loading}
                  apiModel={apiModel}
                  onApiModelChange={setApiModel}
                  centered
                />

                <div className="space-y-2.5 pt-1">
                  <div className="text-center text-[11px] text-[var(--fg-subtle)]">
                    直接输入目标，AI 会按需自主调度以下权益 · 也可点击快速示例
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {QUICK_CAPABILITY_PILLS.map((pill) => {
                      const Icon = pill.icon;
                      return (
                        <button
                          key={pill.label}
                          type="button"
                          onClick={() => setInput(pill.prompt)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[12px] text-[var(--fg-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-all cursor-pointer"
                        >
                          <Icon className="h-3.5 w-3.5 text-[var(--fg-muted)]" />
                          {pill.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 sm:px-8 py-6">
                <div className="max-w-[760px] mx-auto space-y-6">
                  {messages.map((msg) => (
                    <AgentMessage
                      key={msg.id}
                      message={msg}
                      onOpenCompanion={(url, title) => openCompanion(url, title)}
                    />
                  ))}
                </div>
              </div>

              <div className="shrink-0 px-5 sm:px-8 pt-2 pb-4 bg-[var(--canvas)]">
                <AgentComposer
                  value={input}
                  onChange={setInput}
                  onSend={(t) => void handleSend(t)}
                  onStop={handleStop}
                  loading={loading}
                  apiModel={apiModel}
                  onApiModelChange={setApiModel}
                />
              </div>
            </>
          )}
        </div>

        <CompanionPanel />
      </main>

      <SettingsModal />
    </div>
  );
}
