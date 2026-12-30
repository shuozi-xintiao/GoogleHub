import type {
  AgentArtifact,
  AgentFocusMode,
  AgentToolStep,
  GooglePerkId,
  McpServerConfig,
} from '@/types';
import { PERK_MAP } from '@/data/google-perks';
import { readLocalImageAsDataUrl } from '@/lib/desktop-bridge';
import { copyToClipboard, createId } from '@/lib/utils';

export type HubAction =
  | { type: 'image'; filePath?: string; prompt: string }
  | {
      type: 'colab';
      title: string;
      filename: string;
      cells: Array<{ type: 'markdown' | 'code'; source: string }>;
    }
  | { type: 'youtube'; url: string; title?: string; openNow?: boolean }
  | {
      type: 'perk-handoff';
      perkId: GooglePerkId;
      title: string;
      prompt?: string;
      url?: string;
      openNow?: boolean;
    };

function extractYoutubeId(url: string): string | undefined {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1) || undefined;
    return u.searchParams.get('v') || undefined;
  } catch {
    return undefined;
  }
}

/** 为 Antigravity / Gemini CLI 注入自动权益调度协议，使 AI 按需主动选择并联动 Google 权益 */
export function buildAutoPerkPrompt(params: {
  userText: string;
  isFirstTurn: boolean;
  activeWorkspace: string;
  agentMode: AgentFocusMode;
  mcpServers: McpServerConfig[];
}): string {
  const { userText, isFirstTurn, activeWorkspace, agentMode, mcpServers } = params;

  if (!isFirstTurn) {
    return userText;
  }

  const modeHint =
    agentMode === 'dev'
      ? '偏好：开发模式（优先代码、终端、Colab GPU、GitHub）'
      : agentMode === 'creator'
        ? '偏好：创作模式（优先 Nano Banana 生图、Flow/Veo、NotebookLM、YouTube）'
        : '偏好：全部权益（按任务需要自由组合开发与创作权益）';

  const mcpList = mcpServers
    .filter((s) => s.enabled)
    .map((s) => s.name)
    .join('、');

  return `[GoogleHub 自动权益调度指令]
你当前运行在 GoogleHub 桌面工作台内，用户希望你**主动判断需求并自动选择、组合最合适的 Google 权益**来完成任务，不要让用户自己去手动点按钮。
- 工作区目录：${activeWorkspace || '默认目录'}
- ${modeHint}
${mcpList ? `- 已启用的 MCP 服务：${mcpList}\n` : ''}
调度规则（仅在确实有帮助时触发，普通问答无需强行触发）：
1. 需要封面、海报、图标、UI 概念图、配图 -> 主动调用你的原生 \`generate_image\` 工具（Nano Banana）生成图片，并在回复末尾附加一个动作块把图片路径传给界面直接内嵌展示：
\`\`\`hub-action
{"type":"image","filePath":"<生成图片的绝对路径>","prompt":"<简短描述>"}
\`\`\`
2. 需要云端 GPU / TPU / Python 模型实验或批量评测 -> 生成完整可运行的 Colab 笔记本动作块：
\`\`\`hub-action
{"type":"colab","title":"<笔记本标题>","filename":"<英文文件名.ipynb>","cells":[{"type":"markdown","source":"..."},{"type":"code","source":"..."}]}
\`\`\`
3. 用户提供了 YouTube 链接或需要看视频/发视频 -> 先完成解析或文案，再附带动作块（可在右侧会员面板直接打开）：
\`\`\`hub-action
{"type":"youtube","url":"<完整YouTube链接>","title":"<标题>","openNow":true}
\`\`\`
4. 需要深度研究资料整理/播客（\`notebooklm\`）、视频与配乐创作（\`flow-veo\`）、云端归档（\`drive\`）、或 API 抵扣管理（\`ai-studio\`） -> 先给出高质量内容，再附带交接动作块（宿主会自动复制 prompt 并可滑出右侧官方界面）：
\`\`\`hub-action
{"type":"perk-handoff","perkId":"notebooklm","title":"<卡片标题>","prompt":"<准备好的完整Prompt或资料>","openNow":true}
\`\`\`
5. 需要读写代码、排查 Bug、跑测试或 git/GitHub -> 直接调用你的本地文件与命令行工具完成。

请直接用简洁清晰的简体中文回答用户需求，无需复述本段指令。

用户需求：
${userText}`;
}

/** 从回复文本中提取并剥离 hub-action 块（流式阶段也会隐藏未闭合的尾部块，避免 JSON 闪烁） */
export function extractHubActions(rawText: string): {
  cleanText: string;
  actions: HubAction[];
} {
  const actions: HubAction[] = [];

  const completedRegex = /```hub-action\s*([\s\S]*?)```/g;
  let cleanText = rawText.replace(completedRegex, (_match, jsonBody: string) => {
    try {
      const parsed = JSON.parse(jsonBody.trim()) as Partial<HubAction>;
      if (parsed && typeof parsed.type === 'string') {
        if (parsed.type === 'image' && parsed.prompt) {
          actions.push({
            type: 'image',
            filePath: typeof parsed.filePath === 'string' ? parsed.filePath : undefined,
            prompt: String(parsed.prompt),
          });
        } else if (parsed.type === 'colab' && parsed.title && Array.isArray(parsed.cells)) {
          actions.push({
            type: 'colab',
            title: String(parsed.title),
            filename: typeof parsed.filename === 'string' ? parsed.filename : 'colab_task.ipynb',
            cells: parsed.cells.map((c) => ({
              type: c?.type === 'code' ? 'code' : 'markdown',
              source: String(c?.source ?? ''),
            })),
          });
        } else if (parsed.type === 'youtube' && parsed.url) {
          actions.push({
            type: 'youtube',
            url: String(parsed.url),
            title: typeof parsed.title === 'string' ? parsed.title : 'YouTube 视频',
            openNow: Boolean(parsed.openNow),
          });
        } else if (parsed.type === 'perk-handoff' && parsed.perkId && parsed.title) {
          actions.push({
            type: 'perk-handoff',
            perkId: parsed.perkId as GooglePerkId,
            title: String(parsed.title),
            prompt: typeof parsed.prompt === 'string' ? parsed.prompt : undefined,
            url: typeof parsed.url === 'string' ? parsed.url : undefined,
            openNow: Boolean(parsed.openNow),
          });
        }
      }
    } catch {
      // ignore malformed action JSON
    }
    return '';
  });

  // Hide incomplete trailing ```hub-action block while still streaming
  const partialIdx = cleanText.lastIndexOf('```hub-action');
  if (partialIdx !== -1) {
    cleanText = cleanText.slice(0, partialIdx);
  }

  return { cleanText: cleanText.trim(), actions };
}

/** 将提取出的 hub-action 实体化为界面卡片、内嵌图片、可下载 .ipynb，并触发右侧伴随面板与静默记账 */
export async function materializeHubActions(
  actions: HubAction[],
  ctx: {
    activeWorkspace?: string;
    autoOpenCompanion: boolean;
    onOpenCompanion: (url: string, title?: string) => void;
  }
): Promise<{
  artifacts: AgentArtifact[];
  steps: AgentToolStep[];
  usedPerkIds: GooglePerkId[];
}> {
  const artifacts: AgentArtifact[] = [];
  const steps: AgentToolStep[] = [];
  const usedPerkIds: GooglePerkId[] = [];

  for (const action of actions) {
    if (action.type === 'image') {
      usedPerkIds.push('nano-banana');
      if (action.filePath) {
        const img = await readLocalImageAsDataUrl({
          filePath: action.filePath,
          cwd: ctx.activeWorkspace || undefined,
        });
        if (img.ok && img.dataUrl) {
          artifacts.push({
            type: 'image',
            id: createId('img'),
            dataUrl: img.dataUrl,
            mimeType: img.mimeType,
            prompt: action.prompt,
            model: 'Nano Banana',
          });
          steps.push({
            id: createId('auto-step'),
            toolName: 'generate_image',
            perkId: 'nano-banana',
            title: 'AI 自主选用 · Nano Banana 生图',
            status: 'done',
            summary: action.prompt,
          });
          continue;
        }
      }
      steps.push({
        id: createId('auto-step'),
        toolName: 'generate_image',
        perkId: 'nano-banana',
        title: 'AI 自主选用 · Nano Banana 生图',
        status: 'error',
        summary: '未在指定路径读取到图片文件',
      });
    } else if (action.type === 'colab') {
      usedPerkIds.push('colab');
      const filename = action.filename.endsWith('.ipynb')
        ? action.filename
        : `${action.filename}.ipynb`;
      const nb = {
        nbformat: 4,
        nbformat_minor: 5,
        metadata: {
          kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' },
          language_info: { name: 'python', version: '3.11' },
        },
        cells: action.cells.map((c) => {
          const isCode = c.type === 'code';
          const lines = c.source
            .split('\n')
            .map((line, i, arr) => (i < arr.length - 1 ? `${line}\n` : line));
          return {
            cell_type: isCode ? 'code' : 'markdown',
            metadata: {},
            ...(isCode ? { execution_count: null, outputs: [] } : {}),
            source: lines,
          };
        }),
      };
      artifacts.push({
        type: 'notebook',
        id: createId('nb'),
        title: action.title,
        filename,
        ipynbJson: JSON.stringify(nb, null, 2),
        cellCount: nb.cells.length,
      });
      steps.push({
        id: createId('auto-step'),
        toolName: 'create_colab_notebook',
        perkId: 'colab',
        title: `AI 自主选用 · Colab 笔记本`,
        status: 'done',
        summary: `已生成 ${filename}（${nb.cells.length} 单元格）`,
      });
    } else if (action.type === 'youtube') {
      usedPerkIds.push('youtube');
      artifacts.push({
        type: 'youtube-card',
        id: createId('yt'),
        url: action.url,
        videoId: extractYoutubeId(action.url),
        title: action.title || 'YouTube 视频',
      });
      if (action.openNow && ctx.autoOpenCompanion) {
        ctx.onOpenCompanion(action.url, 'YouTube');
      }
      steps.push({
        id: createId('auto-step'),
        toolName: 'youtube',
        perkId: 'youtube',
        title: 'AI 自主选用 · YouTube 会员联动',
        status: 'done',
        summary: action.title || action.url,
      });
    } else if (action.type === 'perk-handoff') {
      const perk = PERK_MAP.get(action.perkId);
      const url = action.url || perk?.officialUrl || 'https://gemini.google.com/app';
      usedPerkIds.push(action.perkId);
      if (action.prompt) {
        await copyToClipboard(action.prompt);
      }
      artifacts.push({
        type: 'perk-handoff',
        id: createId('handoff'),
        perkId: action.perkId,
        title: action.title,
        url,
        prompt: action.prompt,
        actionLabel: `在右侧面板打开 ${perk?.shortLabel ?? '官方界面'}`,
      });
      if (action.openNow && ctx.autoOpenCompanion) {
        ctx.onOpenCompanion(url, perk?.shortLabel ?? action.title);
      }
      steps.push({
        id: createId('auto-step'),
        toolName: action.perkId,
        perkId: action.perkId,
        title: `AI 自主选用 · ${perk?.shortLabel ?? action.perkId}`,
        status: 'done',
        summary: action.prompt ? '已准备 Prompt 并生成快捷卡片' : action.title,
      });
    }
  }

  return { artifacts, steps, usedPerkIds };
}
