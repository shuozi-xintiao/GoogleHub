import type {
  AgentArtifact,
  AgentFocusMode,
  AgentToolStep,
  ChatMessage,
  GooglePerkId,
  IntegrationSettings,
  PermissionMode,
  ThinkingLevel,
} from '@/types';
import type { GeminiContent } from '@/types/electron';
import { runGeminiAgentTurn } from '@/lib/desktop-bridge';
import { failed, services } from './google-tools';
import { createId } from '@/lib/utils';
import { AGENT_FUNCTION_DECLARATIONS, buildSystemInstruction } from './agent-instructions';
import { mapToolToPerk, formatToolTitle, executeAgentTool } from './agent-tools';

export interface RunAgentCallbacks {
  onText?: (text: string) => void;
  onStepUpdate: (steps: AgentToolStep[]) => void;
  onArtifact: (artifact: AgentArtifact) => void;
  onPerkUsed: (perkId: GooglePerkId) => void;
}

export async function dispatchTool(call: { name: string; args: Record<string, unknown> }, params: {
  integrations: IntegrationSettings;
  permissionMode: PermissionMode;
  activeWorkspace: string;
  callbacks: Pick<RunAgentCallbacks, 'onArtifact' | 'onPerkUsed'>;
  step: (step: AgentToolStep) => void;
  signal?: AbortSignal;
}) {
  const { integrations, permissionMode, activeWorkspace, callbacks, step, signal } = params;
  signal?.throwIfAborted();
  let { name, args } = call;
  const start = Date.now();
  let invalid = false;
  if (name === 'google_service') {
    name = String(args.operation || '');
    try { args = JSON.parse(String(args.argsJson || '{}')); }
    catch { invalid = true; }
    invalid ||= !Object.hasOwn(services, name) || !args || typeof args !== 'object' || Array.isArray(args);
  }
  const perkId = mapToolToPerk(name);
  const info = { id: createId('step'), toolName: name, perkId, title: invalid ? '无效工具调用' : formatToolTitle(name, args) };
  step({ ...info, status: 'running', summary: '正在请求…' });
  const outcome = invalid ? failed('Google 工具名或参数无效') : await executeAgentTool(
    name, args, integrations, { permissionMode, activeWorkspace }, {
      signal,
      onArtifact: item => {
        signal?.throwIfAborted();
        callbacks.onArtifact(item);
      },
    }
  ).catch(error => failed(error.message || '服务调用失败'));
  signal?.throwIfAborted();
  if (outcome.ok && !['create_colab_notebook', 'list_colab_tools', 'list_notebook_tools'].includes(name)) {
    callbacks.onPerkUsed(perkId);
  }
  step({
    ...info, status: outcome.ok ? 'done' : 'error', summary: outcome.summary,
    detail: 'detail' in outcome ? outcome.detail : undefined, durationMs: Date.now() - start,
  });
  return outcome;
}

export interface RunAgentResult {
  ok: boolean;
  text: string;
  steps: AgentToolStep[];
  artifacts: AgentArtifact[];
  model: string;
  error?: string;
}

export async function runOrchestratorAgent(params: {
  history: ChatMessage[];
  userText: string;
  model: string;
  thinkingLevel?: ThinkingLevel;
  agentMode?: AgentFocusMode;
  autoSelectPerks?: boolean;
  permissionMode?: PermissionMode;
  activeWorkspace?: string;
  integrations: IntegrationSettings;
  callbacks: RunAgentCallbacks;
  signal?: AbortSignal;
}): Promise<RunAgentResult> {
  const {
    history,
    userText,
    model,
    thinkingLevel = 'high',
    agentMode = 'all',
    autoSelectPerks = true,
    permissionMode = 'standard',
    activeWorkspace = '',
    integrations,
    callbacks,
    signal,
  } = params;
  signal?.throwIfAborted();
  const apiKey = integrations.gemini.apiKey.trim();

  if (!apiKey || !integrations.gemini.enabled) {
    return {
      ok: false,
      text: '尚未配置 **Gemini API Key**。请在「设置 → Gemini API」中填入密钥，或切换到本地引擎。',
      steps: [],
      artifacts: [],
      model,
      error: '缺少 Gemini API Key',
    };
  }


  // Build Gemini multi-turn conversation history (last 10 messages)
  const contents: GeminiContent[] = history
    .slice(-10)
    .filter((m) => m.content.trim().length > 0)
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

  contents.push({
    role: 'user',
    parts: [{ text: userText }],
  });

  const steps: AgentToolStep[] = [];
  const artifacts: AgentArtifact[] = [];
  const effectiveCwd = activeWorkspace || integrations.desktop.cliWorkingDir || '';
  const systemInstruction = buildSystemInstruction(
    integrations,
    agentMode,
    permissionMode,
    effectiveCwd
  );

  const pushOrUpdateStep = (step: AgentToolStep) => {
    const idx = steps.findIndex((s) => s.id === step.id);
    if (idx >= 0) steps[idx] = step;
    else steps.push(step);
    callbacks.onStepUpdate([...steps]);
  };

  let finalText = '';
  const executed = new Set<string>();

  const thinkingBudget =
    thinkingLevel === 'low' ? 1024 : thinkingLevel === 'medium' ? 4096 : 16384;

  for (let round = 0; round < 6; round++) {
    const turn = await runGeminiAgentTurn({
      apiKey,
      baseUrl: integrations.gemini.baseUrl,
      model,
      systemInstruction,
      contents,
      functionDeclarations: autoSelectPerks ? AGENT_FUNCTION_DECLARATIONS : undefined,
      thinkingBudget,
      thinkingLevel,
    }, signal, callbacks.onText ? value => callbacks.onText?.(finalText ? finalText + '\n\n' + value : value) : undefined);
    signal?.throwIfAborted();

    if (!turn.ok) {
      return {
        ok: false,
        text: `调用 Gemini 调度引擎失败：${turn.error ?? '未知错误'}`,
        steps,
        artifacts,
        model,
        error: turn.error,
      };
    }

    if (round === 0 && (turn.text || turn.functionCalls?.length)) callbacks.onPerkUsed('gemini');
    if (turn.text) {
      finalText = finalText ? `${finalText}\n\n${turn.text}` : turn.text;
    }

    if (turn.rawContent) {
      contents.push(turn.rawContent);
    }

    if (!autoSelectPerks || !turn.functionCalls?.length) {
      break;
    }

    const responseParts: GeminiContent['parts'] = [];

    for (const fc of turn.functionCalls) {
      signal?.throwIfAborted();
      const fingerprint = JSON.stringify([fc.name, fc.args]);
      if (executed.has(fingerprint)) return {
        ok: false, text: '已阻止重复调用，详情见工具记录。', steps, artifacts, model,
      };
      executed.add(fingerprint);
      const outcome = await dispatchTool(fc, {
        integrations, permissionMode, activeWorkspace: effectiveCwd, signal, step: pushOrUpdateStep,
        callbacks: {
          onArtifact: item => { artifacts.push(item); callbacks.onArtifact(item); },
          onPerkUsed: callbacks.onPerkUsed,
        },
      });
      responseParts.push({
        functionResponse: {
          id: fc.id,
          name: fc.name,
          response: outcome.modelPayload,
        },
      });
    }

    contents.push({
      role: 'function',
      parts: responseParts,
    });
  }

  const failure = steps.find(step => step.status === 'error');
  const unfinished = contents.at(-1)?.role === 'function';
  return {
    ok: !failure && !unfinished && Boolean(finalText || steps.length),
    text: failure ? '工具调用未完成：' + failure.summary :
      unfinished ? '已到达本轮工具调用上限，请查看步骤。' : finalText || steps.at(-1)?.summary || '模型未返回内容',
    steps,
    artifacts,
    model,
  };
}
