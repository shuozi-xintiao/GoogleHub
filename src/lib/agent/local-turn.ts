import type { AgentToolStep, PermissionMode } from '@/types';
import type { EngineChunkEvent } from '@/types/electron';
import { streamLocalEngine } from '@/lib/desktop-bridge';

interface LocalTurn {
  engine: 'antigravity' | 'gemini-cli';
  prompt: string;
  cwd?: string;
  model?: string;
  conversationId?: string;
  permissionMode: PermissionMode;
  signal: AbortSignal;
  onText: (text: string) => void;
  onSteps?: (steps: AgentToolStep[]) => void;
  onConversation?: (id: string) => void;
}

type StepUpdate = NonNullable<NonNullable<EngineChunkEvent['event']>['step_update']>;

function makeStep(update: StepUpdate, index: number): AgentToolStep {
  const name = update.tool_name || update.step_type || 'tool';
  const status = update.state === 'DONE' ? 'done' : update.state === 'ERROR' ? 'error' : 'running';
  return {
    id: `agy-step-${index}`,
    toolName: name,
    perkId: name.includes('image') ? 'nano-banana' : 'local-dev',
    title: name,
    status,
    summary: update.summary || (status === 'done' ? '已完成' : status === 'error' ? '执行失败' : '执行中…'),
    durationMs: update.duration_seconds ? Math.round(update.duration_seconds * 1000) : undefined,
  };
}

export async function runLocalTurn(params: LocalTurn): Promise<string> {
  const { engine, signal, onText, onSteps, onConversation, ...request } = params;
  let text = '';
  let status: string | undefined;
  const steps = new Map<number, AgentToolStep>();

  const append = (delta?: string) => {
    if (!delta) return;
    text += delta;
    onText(text);
  };

  const done = await streamLocalEngine(engine, request, signal, (chunk) => {
    if (chunk.type === 'text-delta') return append(chunk.delta);
    if (chunk.type === 'raw' && chunk.text) return append(chunk.text + '\n');

    const event = chunk.event;
    if (event?.event === 'init' && event.conversation_id) {
      onConversation?.(event.conversation_id);
    } else if (event?.event === 'result' && event.result) {
      const result = event.result;
      if (result.conversation_id) onConversation?.(result.conversation_id);
      status = result.status;
      if (result.response) {
        text = result.response;
        onText(text);
      }
    } else if (event?.event === 'step_update' && event.step_update) {
      const update = event.step_update;
      if (update.step_type === 'agent_response') return append(update.text_delta);
      if (!onSteps || !update.step_type || ['user_input', 'system_message'].includes(update.step_type)) return;
      const index = update.step_index ?? steps.size;
      steps.set(index, makeStep(update, index));
      onSteps([...steps.values()]);
    }
  });

  signal.throwIfAborted();
  if (done.exitCode != null && done.exitCode !== 0) {
    throw new Error(done.stderr || `退出码 ${done.exitCode}`);
  }
  if (status && status !== 'SUCCESS') throw new Error(`状态：${status}`);
  if (!text.trim()) throw new Error(done.stderr || '未收到可验证的模型回复');
  return text.trim();
}
