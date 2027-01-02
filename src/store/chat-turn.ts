import type { AgentStore } from './use-agent-store';
import type { ChatMessage } from '@/types';
import { ENGINE_LABELS } from '@/types';
import { followCode } from '@/lib/agent/live-code';
import { runOrchestratorAgent } from '@/lib/agent/orchestrator';
import { runLocalAgent } from '@/lib/agent/perk-router';
import { refreshAccount } from '@/lib/google-account';

export async function runChatTurn(
  store: AgentStore,
  text: string,
  apiModel: string,
  forceNewSession: boolean,
  signal: AbortSignal
) {
  const {
    engine, agyModel, agentMode, permissionMode, apiThinkingLevel,
    autoSelectPerks, activeWorkspace, integrations, recordPerkUsage,
  } = store;
  const active = forceNewSession ? undefined : store.sessions.find(
    (session) => session.id === store.activeSessionId
  );
  const session = active ?? store.createSession(text.slice(0, 26));
  const model = engine === 'antigravity' ? agyModel : engine === 'gemini-cli' ? engine : apiModel;

  if (store.activeNav !== 'chat') store.setActiveNav('chat');
  store.appendMessage(session.id, { role: 'user', content: text });
  const assistant = store.appendMessage(session.id, {
    role: 'assistant', content: '', steps: [], artifacts: [], model,
  });

  const update = (patch: Partial<ChatMessage>) => {
    if (signal.aborted) return;
    store.updateMessage(session.id, assistant.id, (prev) => ({ ...prev, ...patch }));
  };
  const finishWithError = (message: string) => {
    store.updateMessage(session.id, assistant.id, (prev) => ({
      ...prev,
      content: prev.content ? `${prev.content}\n\n${message}` : message,
      steps: prev.steps?.map((step) => step.status === 'running'
        ? { ...step, status: 'error', summary: message }
        : step),
    }));
  };
  const onAbort = () => finishWithError('（已中断）');
  signal.addEventListener('abort', onAbort, { once: true });

  const live = await followCode(activeWorkspace, signal, permissionMode !== 'readonly');
  let success = false;
  try {
    signal.throwIfAborted();
    if (engine === 'gemini-api') {
      const result = await runOrchestratorAgent({
        signal,
        history: session.messages,
        userText: text,
        model,
        thinkingLevel: apiThinkingLevel,
        agentMode,
        autoSelectPerks,
        permissionMode,
        activeWorkspace,
        integrations,
        callbacks: {
          onText: value => { live.text(value); update({ content: value }); },
          onStepUpdate: (steps) => update({ steps }),
          onArtifact: (artifact) => {
            store.updateMessage(session.id, assistant.id, (prev) => ({
              ...prev,
              artifacts: [...(prev.artifacts ?? []), artifact],
            }));
          },
          onPerkUsed: recordPerkUsage,
        },
      });
      success = result.ok;
      if (success) live.text(result.text, true);
      update({ content: result.text, steps: result.steps, artifacts: result.artifacts });
      return;
    }

    const result = await runLocalAgent({
      engine, text, model: agyModel, permissionMode, activeWorkspace, autoSelectPerks, signal, integrations,
      conversationId: session.agyConversationId,
      onConversation: id => store.setSessionAgyConversationId(session.id, id),
      onSteps: steps => update({ steps }),
      onText: value => { live.text(value); update({ content: value }); },
      onArtifact: artifact => store.updateMessage(session.id, assistant.id, prev => ({
        ...prev, artifacts: [...(prev.artifacts ?? []), artifact],
      })),
      onPerkUsed: recordPerkUsage,
    });
    success = result.ok;
    if (success) live.text(result.text, true);
    update({ content: result.text });
  } catch (error) {
    if (!signal.aborted) {
      const reason = error instanceof Error ? error.message : '未知错误';
      finishWithError(`调用 ${ENGINE_LABELS[engine]} 失败：${reason}`);
    }
  } finally {
    await live.finish(success);
    signal.removeEventListener('abort', onAbort);
    if (engine === 'antigravity' && !signal.aborted) {
      void refreshAccount();
    }
  }
}
