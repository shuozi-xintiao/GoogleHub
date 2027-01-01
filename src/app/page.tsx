'use client';

import * as React from 'react';
import { motion, AnimatePresence } from 'motion/react';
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
import { GroupChatView } from '@/components/agent/group-chat-view';
import { SettingsModal } from '@/components/agent/settings-modal';
import { CommandPalette } from '@/components/agent/command-palette';
import { CodeSeaCanvas } from '@/components/ui/code-sea-canvas';
import { BentoScenarios } from '@/components/ui/bento-scenarios';
import { PulseLine, PulseProgress } from '@/components/ui/pulse';
import { EASE_OUT_EXPO } from '@/lib/motion';

export default function AgentWorkspacePage() {
  const hasHydrated = useAgentStore((s) => s.hasHydrated);
  const theme = useAgentStore((s) => s.theme);
  const activeNav = useAgentStore((s) => s.activeNav);
  const engine = useAgentStore((s) => s.engine);
  const agyModel = useAgentStore((s) => s.agyModel);
  const apiThinkingLevel = useAgentStore((s) => s.apiThinkingLevel);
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
  const requestComposerFocus = useAgentStore((s) => s.requestComposerFocus);

  const [input, setInput] = React.useState('');
  const [apiModel, setApiModel] = React.useState('gemini-2.5-pro');
  const [loading, setLoading] = React.useState(false);
  const [pulseNonce, setPulseNonce] = React.useState(0);
  const [greeting, setGreeting] = React.useState('');

  React.useEffect(() => {
    const h = new Date().getHours();
    setGreeting(
      h < 5 ? '夜深了' : h < 11 ? '早上好' : h < 13 ? '中午好' : h < 18 ? '下午好' : '晚上好'
    );
  }, []);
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
        thinkingLevel: apiThinkingLevel,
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

      <main className="flex-1 min-w-0 h-full flex overflow-hidden rounded-tl-2xl border-t border-l border-[var(--border)] bg-[var(--canvas)] transition-colors duration-250">
        <div className="flex-1 min-w-0 flex flex-col h-full relative">
          <PulseProgress active={loading} />
          <AnimatePresence mode="wait" initial={false}>
            {activeNav === 'group' ? (
              <motion.div
                key="view-group"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                className="flex-1 min-h-0 h-full"
              >
                <GroupChatView apiModel={apiModel} />
              </motion.div>
            ) : activeNav === 'perks' ? (
              <motion.div
                key="view-perks"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                className="flex-1 min-h-0 h-full"
              >
                <PerksView
                  onTryPrompt={(p) => {
                    setActiveNav('chat');
                    setInput(p);
                    void handleSend(p, true);
                  }}
                />
              </motion.div>
            ) : activeNav === 'automations' ? (
              <motion.div
                key="view-automations"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                className="flex-1 min-h-0 h-full"
              >
                <AutomationsView onRunTask={handleRunAutomation} />
              </motion.div>
            ) : activeNav === 'artifacts' ? (
              <motion.div
                key="view-artifacts"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                className="flex-1 min-h-0 h-full"
              >
                <ArtifactsView />
              </motion.div>
            ) : messages.length === 0 ? (
              <motion.div
                key="view-chat-empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                className="relative flex-1 flex flex-col items-center justify-center px-6 py-8 overflow-y-auto overflow-x-hidden"
              >
                <CodeSeaCanvas active={loading} pulseNonce={pulseNonce} theme={theme} />
                <div className="relative z-10 w-full max-w-[740px] space-y-5">
                  <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.42, ease: EASE_OUT_EXPO }}
                    className="flex flex-col items-center justify-center text-center gap-2"
                  >
                    <h1 className="font-serif text-[32px] sm:text-[38px] font-normal tracking-tight leading-tight text-[var(--fg)]">
                      {greeting ? `${greeting}，` : ''}我们今天要做什么？
                    </h1>
                    <PulseLine className="w-48 h-5 mt-1" active={loading} nonce={pulseNonce} />
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, y: 16, scale: 0.985 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.45, delay: 0.06, ease: EASE_OUT_EXPO }}
                  >
                    <AgentComposer
                      value={input}
                      onChange={setInput}
                      onSend={(t) => void handleSend(t)}
                      onStop={handleStop}
                      onTypingPulse={() => setPulseNonce((n) => n + 1)}
                      loading={loading}
                      apiModel={apiModel}
                      onApiModelChange={setApiModel}
                      centered
                    />
                  </motion.div>

                  <BentoScenarios
                    onSelectPrompt={(prompt) => {
                      setInput(prompt);
                      setPulseNonce((n) => n + 1);
                      requestComposerFocus();
                    }}
                  />
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="view-chat-active"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                className="flex-1 min-h-0 flex flex-col h-full"
              >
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
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <CompanionPanel />
      </main>

      <SettingsModal />
      <CommandPalette
        onSelectPrompt={(p) => {
          setActiveNav('chat');
          setInput(p);
          setPulseNonce((n) => n + 1);
          requestComposerFocus();
        }}
      />
    </div>
  );
}
