import type { GroupAgentId, GroupChatMessage } from '@/types';
import { GROUP_AGENTS } from '@/data/group-agents';
import { runGeminiAgentTurn } from '@/lib/desktop-bridge';
import { followCode } from '@/lib/agent/live-code';
import { runLocalTurn } from '@/lib/agent/local-turn';
import type { AgentStore } from './types';

export type GroupRequest = { type: 'send'; text: string } | { type: 'continue' } | { type: 'summary' };

function buildTranscript(messages: GroupChatMessage[]) {
  return messages
    .slice(-14)
    .filter((message) => message.content.trim())
    .map(({ senderName, senderRole, content }) =>
      `【${senderName}${senderRole ? ` · ${senderRole}` : ''}】: ${content.trim()}`
    )
    .join('\n\n');
}

async function runSingleTurn(
  store: AgentStore,
  apiModel: string,
  signal: AbortSignal,
  prompt: string,
  messageId: string
) {
  const { engine, integrations, agyModel, activeWorkspace, updateGroupMessage } = store;
  const live = await followCode(activeWorkspace, signal, false);
  let success = false;
  const onText = (content: string) => {
    live.text(content);
    if (!signal.aborted) updateGroupMessage(messageId, (prev) => ({ ...prev, content }));
  };
  const onAbort = () => {
    updateGroupMessage(messageId, (prev) => ({
      ...prev,
      content: prev.content ? prev.content + '\n\n（已中断）' : '（已中断）',
    }));
  };
  signal.addEventListener('abort', onAbort, { once: true });
  try {
    let reply: string;
    if (engine === 'gemini-api') {
      const result = await runGeminiAgentTurn({
        apiKey: integrations.gemini.apiKey,
        baseUrl: integrations.gemini.baseUrl,
        model: apiModel,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      }, signal, onText);
      reply = result.ok ? result.text || '（暂无回应）' : `调用 Gemini API 失败：${result.error}`;
    } else {
      reply = await runLocalTurn({
        engine,
        prompt,
        signal,
        cwd: activeWorkspace || undefined,
        model: agyModel,
        permissionMode: 'readonly',
        onText,
      });
    }
    success = true;
    live.text(reply, true);
    onText(reply);
    return reply;
  } catch (error) {
    const message = error instanceof Error ? error.message : '未知错误';
    const reply = `执行异常：${message}`;
    onText(reply);
    return reply;
  } finally {
    await live.finish(success);
    signal.removeEventListener('abort', onAbort);
  }
}

export async function runGroupTurn(
  store: AgentStore,
  request: GroupRequest,
  apiModel: string,
  signal: AbortSignal,
  onSpeaker: (speaker: GroupAgentId | 'summary') => void
) {
  signal.throwIfAborted();
  const { groupMessages, groupActiveAgents, appendGroupMessage } = store;
  if (request.type === 'summary') {
    onSpeaker('summary');
    const message = appendGroupMessage({
      senderType: 'summary',
      senderName: '最终共识纪要',
      senderRole: '主持汇总',
      content: '',
    });
    const prompt = `你现在是圆桌主持人。请基于下面几位 Agent 的讨论记录，用简洁清晰的简体中文输出一份**可执行共识纪要**（包含：1. 核心共识 2. 主要分歧与取舍 3. 接下来立刻执行的 3 步行动清单）：\n\n${buildTranscript(groupMessages)}`;
    await runSingleTurn(store, apiModel, signal, prompt, message.id);
    return;
  }

  const localTranscript = [...groupMessages];
  const text = request.type === 'send' ? request.text : '';
  if (text) {
    localTranscript.push(appendGroupMessage({ senderType: 'user', senderName: '我', content: text }));
  }
  const mentioned = GROUP_AGENTS.filter((agent) => text.includes(`@${agent.name}`));
  const speakers = mentioned.length
    ? mentioned
    : GROUP_AGENTS.filter((agent) => groupActiveAgents.includes(agent.id));

  for (const persona of speakers) {
    if (signal.aborted) break;
    onSpeaker(persona.id);
    const message = appendGroupMessage({
      senderType: 'agent',
      agentId: persona.id,
      senderName: persona.name,
      senderRole: persona.role,
      content: '',
    });
    const prompt = `${persona.systemPrompt}\n\n以下是当前的群聊讨论记录，请直接以「${persona.name}」的身份发表你的观点（不要重复自我介绍，不要输出多余前缀，始终使用简体中文）：\n\n${buildTranscript(localTranscript)}`;
    const content = await runSingleTurn(store, apiModel, signal, prompt, message.id);
    localTranscript.push({ ...message, content });
  }
}
