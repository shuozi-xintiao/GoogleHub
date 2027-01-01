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
import type {
  GeminiContent,
  GeminiFunctionDeclaration,
} from '@/types/electron';
import { PERK_MAP } from '@/data/google-perks';
import {
  analyzeYoutubeWithGemini,
  callMcpTool,
  generateNanoBananaImage,
  listWorkspaceFiles,
  readWorkspaceFile,
  runAntigravityOnce,
  runGeminiAgentTurn,
  runLocalCli,
  writeWorkspaceFile,
} from '@/lib/desktop-bridge';
import { createId, copyToClipboard } from '@/lib/utils';

const AGENT_FUNCTION_DECLARATIONS: GeminiFunctionDeclaration[] = [
  {
    name: 'generate_image',
    description:
      '调用 Nano Banana（官方 Gemini 原生图像生成）直接生成图片并嵌入对话预览。适合生成封面图、UI 概念图、图标、配图、海报等。',
    parameters: {
      type: 'OBJECT',
      properties: {
        prompt: {
          type: 'STRING',
          description: '详细、高质量的画面描述（包含风格、构图、光线、配色）',
        },
        aspectRatio: {
          type: 'STRING',
          description: '宽高比，例如 "16:9", "1:1", "9:16", "4:3"',
        },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'analyze_youtube_video',
    description:
      '使用官方 Gemini 原生能力直接分析 YouTube 视频 URL 的内容，提炼核心要点、时间点、代码思路，并附带可点击在右侧伴随面板无广告观看的卡片。',
    parameters: {
      type: 'OBJECT',
      properties: {
        url: { type: 'STRING', description: '完整的 YouTube 视频 URL' },
        question: { type: 'STRING', description: '想从视频中提取或解答的具体问题' },
      },
      required: ['url'],
    },
  },
  {
    name: 'create_colab_notebook',
    description:
      '生成一个结构完整、可直接下载并上传至 Google Colab（利用云端 GPU/TPU）运行的 Jupyter Notebook (.ipynb) 文件。',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'Notebook 标题' },
        filename: { type: 'STRING', description: '英文文件名（以 .ipynb 结尾）' },
        cells: {
          type: 'ARRAY',
          description: 'Notebook 单元格列表',
          items: {
            type: 'OBJECT',
            properties: {
              type: { type: 'STRING', description: 'markdown 或 code' },
              source: { type: 'STRING', description: '单元格文本或 Python 代码' },
            },
            required: ['type', 'source'],
          },
        },
      },
      required: ['title', 'filename', 'cells'],
    },
  },
  {
    name: 'run_local_command',
    description:
      '在桌面端本机工作区执行 PowerShell 命令（如 git status、dir、npm run build、或官方 gemini CLI），返回 stdout/stderr。',
    parameters: {
      type: 'OBJECT',
      properties: {
        command: { type: 'STRING', description: '要执行的 PowerShell 命令' },
      },
      required: ['command'],
    },
  },
  {
    name: 'manage_workspace_file',
    description: '安全地列出目录、读取或写入用户本地工作区内的代码与文档文件。',
    parameters: {
      type: 'OBJECT',
      properties: {
        action: { type: 'STRING', description: 'list | read | write' },
        path: { type: 'STRING', description: '相对工作区根目录的路径，默认 "."' },
        content: { type: 'STRING', description: '当 action 为 write 时要写入的完整文本内容' },
      },
      required: ['action'],
    },
  },
  {
    name: 'call_mcp_tool',
    description: '调用用户在设置页已接入的任意本地或远程 MCP Server 工具（如 Colab/Jupyter、Drive、GitHub、YouTube 等）。',
    parameters: {
      type: 'OBJECT',
      properties: {
        serverNameOrId: { type: 'STRING', description: 'MCP Server 名称或 ID（留空默认取第一个已启用的 Server）' },
        toolName: { type: 'STRING', description: '目标 MCP tool 名称' },
        argsJson: { type: 'STRING', description: 'JSON 字符串格式的调用参数，例如 "{}"' },
      },
      required: ['toolName'],
    },
  },
  {
    name: 'delegate_to_antigravity',
    description:
      '将复杂代码开发、多文件重构、排查 Bug、运行测试等重型工程任务直接委派给本机已安装的 Antigravity Agent (agy.exe) 执行并返回结果。',
    parameters: {
      type: 'OBJECT',
      properties: {
        prompt: { type: 'STRING', description: '交给 Antigravity 的完整任务指令' },
        model: { type: 'STRING', description: '可选模型 ID，默认使用当前配置' },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'open_google_perk',
    description:
      '当任务需要纯网页官方权益（NotebookLM Plus、Flow/Veo 视频音乐、Google Drive 2TB、YouTube Studio、AI Studio、Colab 网页）时，整理好配套 Prompt/资料并生成一键在右侧官方伴随面板打开的交接卡片。',
    parameters: {
      type: 'OBJECT',
      properties: {
        perkId: {
          type: 'STRING',
          description: '目标权益 ID：notebooklm | flow-veo | drive | youtube | ai-studio | colab',
        },
        title: { type: 'STRING', description: '卡片标题' },
        prompt: { type: 'STRING', description: '已准备好的 Prompt / 资料摘要（会自动复制）' },
        url: { type: 'STRING', description: '可选，覆盖默认官方 URL' },
        openNow: { type: 'BOOLEAN', description: '是否立即滑出右侧伴随面板打开该官方页面' },
      },
      required: ['perkId', 'title'],
    },
  },
];

function buildSystemInstruction(
  integrations: IntegrationSettings,
  agentMode: AgentFocusMode,
  permissionMode: PermissionMode,
  activeWorkspace: string
): string {
  const mcpSummary =
    integrations.mcpServers.filter((s) => s.enabled).length > 0
      ? integrations.mcpServers
          .filter((s) => s.enabled)
          .map(
            (s) =>
              `- ${s.name} (id=${s.id}, endpoint=${s.endpoint}${
                s.discoveredTools?.length ? `, tools=[${s.discoveredTools.join(', ')}]` : ''
              })`
          )
          .join('\n')
      : '（当前暂无已启用的 MCP Server，可在设置中接入）';

  const modeHint =
    agentMode === 'dev'
      ? '当前用户处于「开发模式」，请优先侧重工程架构、代码质量、CLI 审查与 Colab GPU 算力。'
      : agentMode === 'creator'
        ? '当前用户处于「创作模式」，请优先侧重视觉设计（Nano Banana）、视频/音乐（Flow/Veo）、NotebookLM 播客脚本与 YouTube 内容策划。'
        : '当前用户处于「全部权益模式」，请根据任务自动组合开发与创作能力。';

  const permHint =
    permissionMode === 'readonly'
      ? '权限策略：仅只读（禁止写入文件与执行终端命令）。'
      : permissionMode === 'standard'
        ? '权限策略：标准模式（可读写工作区文件，避免未经确认的破坏性删除命令）。'
        : '权限策略：完全权限（可执行工作区命令与文件读写）。';

  return `你是「GoogleHub」的总控调度 Agent，自主理解用户意图，并调度 Google AI Pro 全家桶权益 + YouTube 会员 + 本地开发工具 + MCP 工具来完成任务。

## 当前上下文
- 当前工作区目录：${activeWorkspace || '未设置（默认用户主目录）'}
- ${modeHint}
- ${permHint}

## 你可以自主调用的工具
1. \`generate_image\`（Nano Banana 原生生图）：用户提到画图、生成封面、海报、图标、UI 概念图时直接调用。
2. \`analyze_youtube_video\`（YouTube 原生视频理解）：用户粘贴 YouTube URL 时直接调用分析，并可配合右侧伴随面板用会员账号无广告播放。
3. \`create_colab_notebook\`（Google Colab 云端算力）：需要跑 Python / GPU / 模型微调 / 批量评测时直接生成完整 .ipynb。
4. \`run_local_command\` / \`manage_workspace_file\`（本地开发 / Gemini CLI）：查看、编写项目文件或执行 PowerShell / git / gemini CLI。
5. \`call_mcp_tool\`（MCP 万物互联）：调用用户已接入的 MCP 服务。
6. \`open_google_perk\`（官方伴随面板交接）：NotebookLM Plus、Flow/Veo 视频音乐、Google Drive、YouTube Studio、AI Studio 需用户登录官方网页时，整理好 Prompt 并交接给右侧面板。

## 当前已启用的 MCP 服务
${mcpSummary}

## 回答风格
- 始终使用简洁、结构清晰的**简体中文**回答。
- 优先真正执行工具，不要只是嘴上说“你可以去打开 XX 网站”。
- 遇到以 \`/NanoBanana\`、\`/YouTube\`、\`/Antigravity\`、\`/Colab\`、\`/NotebookLM\`、\`/Flow\`、\`/MCP\`（或旧版 \`/生图\`、\`/看视频\`、\`/写代码\`、\`/调研播客\`、\`/MCP调度\`）开头的指令时，精准路由到对应工具。`;
}

function extractYoutubeId(url: string): string | undefined {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1) || undefined;
    return u.searchParams.get('v') || undefined;
  } catch {
    return undefined;
  }
}

export interface RunAgentCallbacks {
  onStepUpdate: (steps: AgentToolStep[]) => void;
  onArtifact: (artifact: AgentArtifact) => void;
  onPerkUsed: (perkId: GooglePerkId) => void;
  onOpenCompanion: (url: string, title?: string) => void;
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
  } = params;
  const apiKey = integrations.gemini.apiKey.trim();

  if (!apiKey || !integrations.gemini.enabled) {
    return {
      ok: false,
      text: '尚未配置 **Gemini API Key**。请点击右上角 **设置 (⚙)** 填入你的 Google AI Studio API Key（Google AI Pro 会员可领取月度开发者抵扣金使用），即可开启自主调度全部 Google 权益。',
      steps: [],
      artifacts: [],
      model,
      error: '缺少 Gemini API Key',
    };
  }

  callbacks.onPerkUsed('gemini');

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
    });

    if (!turn.ok) {
      return {
        ok: false,
        text: finalText || `调用 Gemini 调度引擎失败：${turn.error ?? '未知错误'}`,
        steps,
        artifacts,
        model,
        error: turn.error,
      };
    }

    if (turn.text) {
      finalText = finalText ? `${finalText}\n\n${turn.text}` : turn.text;
    }

    if (turn.rawContent) {
      contents.push(turn.rawContent);
    }

    if (!turn.functionCalls || turn.functionCalls.length === 0) {
      break;
    }

    const responseParts: GeminiContent['parts'] = [];

    for (const fc of turn.functionCalls) {
      const start = Date.now();
      const stepId = createId('step');
      const perkId = mapToolToPerk(fc.name, fc.args);
      const stepTitle = formatToolTitle(fc.name, fc.args);

      pushOrUpdateStep({
        id: stepId,
        toolName: fc.name,
        perkId,
        title: stepTitle,
        status: 'running',
        summary: '执行中…',
      });

      const outcome = await executeAgentTool(
        fc.name,
        fc.args,
        integrations,
        { permissionMode, activeWorkspace: effectiveCwd },
        {
          onArtifact: (art) => {
            artifacts.push(art);
            callbacks.onArtifact(art);
          },
          onOpenCompanion: callbacks.onOpenCompanion,
        }
      );

      callbacks.onPerkUsed(perkId);

      pushOrUpdateStep({
        id: stepId,
        toolName: fc.name,
        perkId,
        title: stepTitle,
        status: outcome.ok ? 'done' : 'error',
        summary: outcome.summary,
        detail: outcome.detail,
        durationMs: Date.now() - start,
      });

      responseParts.push({
        functionResponse: {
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

  return {
    ok: true,
    text: finalText || '已完成调度，结果见上方生成的卡片或步骤。',
    steps,
    artifacts,
    model,
  };
}

function mapToolToPerk(name: string, args: Record<string, unknown>): GooglePerkId {
  if (name === 'generate_image') return 'nano-banana';
  if (name === 'analyze_youtube_video') return 'youtube';
  if (name === 'create_colab_notebook') return 'colab';
  if (name === 'run_local_command' || name === 'manage_workspace_file' || name === 'delegate_to_antigravity') return 'local-dev';
  if (name === 'call_mcp_tool') return 'mcp';
  if (name === 'open_google_perk') {
    const id = String(args.perkId || '') as GooglePerkId;
    if (PERK_MAP.has(id)) return id;
  }
  return 'gemini';
}

function formatToolTitle(name: string, args: Record<string, unknown>): string {
  switch (name) {
    case 'generate_image':
      return 'Nano Banana 图像生成';
    case 'analyze_youtube_video':
      return 'YouTube 视频内容解析';
    case 'create_colab_notebook':
      return `生成 Colab 笔记本 · ${String(args.filename || 'notebook.ipynb')}`;
    case 'run_local_command':
      return `执行本地命令 · ${String(args.command || '').slice(0, 28)}`;
    case 'manage_workspace_file':
      return `工作区文件 (${String(args.action || 'list')}) · ${String(args.path || '.')}`;
    case 'call_mcp_tool':
      return `MCP 工具 · ${String(args.toolName || '')}`;
    case 'delegate_to_antigravity':
      return '委派给本机 Antigravity (agy)';
    case 'open_google_perk': {
      const perk = PERK_MAP.get(String(args.perkId || '') as GooglePerkId);
      return `联动权益 · ${perk?.shortLabel || String(args.title || '官方网页')}`;
    }
    default:
      return name;
  }
}

async function executeAgentTool(
  name: string,
  args: Record<string, unknown>,
  integrations: IntegrationSettings,
  policy: { permissionMode: PermissionMode; activeWorkspace: string },
  ctx: {
    onArtifact: (art: AgentArtifact) => void;
    onOpenCompanion: (url: string, title?: string) => void;
  }
): Promise<{
  ok: boolean;
  summary: string;
  detail?: string;
  modelPayload: Record<string, unknown>;
}> {
  if (name === 'generate_image') {
    const prompt = String(args.prompt || '').trim();
    const aspectRatio = args.aspectRatio ? String(args.aspectRatio) : '16:9';
    const res = await generateNanoBananaImage({
      apiKey: integrations.gemini.apiKey,
      baseUrl: integrations.gemini.baseUrl,
      prompt,
      aspectRatio,
    });
    if (!res.ok || !res.dataUrl) {
      return {
        ok: false,
        summary: res.error || '生图失败',
        modelPayload: { ok: false, error: res.error || '生图失败' },
      };
    }
    ctx.onArtifact({
      type: 'image',
      id: createId('img'),
      dataUrl: res.dataUrl,
      mimeType: res.mimeType,
      prompt,
      model: res.model,
    });
    return {
      ok: true,
      summary: `已生成图片（${res.model ?? 'Nano Banana'}）`,
      modelPayload: { ok: true, model: res.model, caption: res.caption || '图片已直接嵌入对话展示给用户' },
    };
  }

  if (name === 'analyze_youtube_video') {
    const url = String(args.url || '').trim();
    const question = String(args.question || '请总结这个视频的核心观点、关键时间点与可落地代码思路。');
    ctx.onArtifact({
      type: 'youtube-card',
      id: createId('yt'),
      url,
      videoId: extractYoutubeId(url),
      title: 'YouTube 视频源',
    });
    const res = await analyzeYoutubeWithGemini({
      apiKey: integrations.gemini.apiKey,
      baseUrl: integrations.gemini.baseUrl,
      model: 'gemini-2.5-flash',
      url,
      question,
    });
    if (!res.ok) {
      return {
        ok: false,
        summary: res.error || '视频解析失败',
        modelPayload: { ok: false, error: res.error, url },
      };
    }
    return {
      ok: true,
      summary: '已完成视频内容理解',
      detail: res.text?.slice(0, 400),
      modelPayload: { ok: true, analysis: res.text },
    };
  }

  if (name === 'create_colab_notebook') {
    const title = String(args.title || 'Colab Notebook');
    let filename = String(args.filename || 'colab_task.ipynb').trim();
    if (!filename.endsWith('.ipynb')) filename += '.ipynb';
    const rawCells = Array.isArray(args.cells) ? args.cells : [];
    const nb = {
      nbformat: 4,
      nbformat_minor: 5,
      metadata: {
        kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' },
        language_info: { name: 'python', version: '3.11' },
      },
      cells: rawCells.map((c) => {
        const obj = c as { type?: string; source?: string };
        const isCode = obj.type === 'code';
        const lines = String(obj.source || '')
          .split('\n')
          .map((line, idx, arr) => (idx < arr.length - 1 ? `${line}\n` : line));
        return {
          cell_type: isCode ? 'code' : 'markdown',
          metadata: {},
          ...(isCode ? { execution_count: null, outputs: [] } : {}),
          source: lines,
        };
      }),
    };
    const ipynbJson = JSON.stringify(nb, null, 2);
    ctx.onArtifact({
      type: 'notebook',
      id: createId('nb'),
      title,
      filename,
      ipynbJson,
      cellCount: nb.cells.length,
    });
    return {
      ok: true,
      summary: `已生成 ${nb.cells.length} 个单元格的 ${filename}`,
      modelPayload: { ok: true, filename, cellCount: nb.cells.length },
    };
  }

  if (name === 'run_local_command') {
    if (policy.permissionMode === 'readonly') {
      return {
        ok: false,
        summary: '当前为「仅只读」模式，已拦截命令执行',
        modelPayload: { ok: false, error: '当前权限模式为仅只读，请切换至标准模式或完全权限后重试。' },
      };
    }
    const command = String(args.command || '').trim();
    const res = await runLocalCli({
      command,
      cwd: policy.activeWorkspace || undefined,
    });
    const combined = [res.stdout, res.stderr ? `[stderr]\n${res.stderr}` : '']
      .filter(Boolean)
      .join('\n')
      .trim();
    return {
      ok: res.ok,
      summary: res.ok ? `退出码 0 (${res.durationMs}ms)` : res.error || `退出码 ${res.exitCode}`,
      detail: combined.slice(0, 600),
      modelPayload: {
        ok: res.ok,
        exitCode: res.exitCode,
        stdout: res.stdout.slice(0, 8000),
        stderr: res.stderr.slice(0, 3000),
        error: res.error,
      },
    };
  }

  if (name === 'manage_workspace_file') {
    const action = String(args.action || 'list');
    const targetPath = String(args.path || '.');
    const cwd = policy.activeWorkspace || undefined;

    if (action === 'read') {
      const res = await readWorkspaceFile({ filePath: targetPath, cwd });
      return {
        ok: res.ok,
        summary: res.ok ? `已读取 ${targetPath}` : res.error || '读取失败',
        modelPayload: { ok: res.ok, content: res.content, error: res.error },
      };
    }
    if (action === 'write') {
      if (policy.permissionMode === 'readonly') {
        return {
          ok: false,
          summary: '当前为「仅只读」模式，已拦截文件写入',
          modelPayload: { ok: false, error: '当前权限模式为仅只读，请切换至标准模式或完全权限后重试。' },
        };
      }
      const res = await writeWorkspaceFile({
        filePath: targetPath,
        content: String(args.content ?? ''),
        cwd,
      });
      return {
        ok: res.ok,
        summary: res.ok ? `已写入 ${targetPath}` : res.error || '写入失败',
        modelPayload: { ok: res.ok, path: res.path, error: res.error },
      };
    }
    const res = await listWorkspaceFiles({ dirPath: targetPath, cwd });
    return {
      ok: res.ok,
      summary: res.ok ? `列出 ${res.entries?.length ?? 0} 项` : res.error || '列出失败',
      modelPayload: { ok: res.ok, path: res.path, entries: res.entries, error: res.error },
    };
  }

  if (name === 'call_mcp_tool') {
    const serverKey = String(args.serverNameOrId || '').trim().toLowerCase();
    const server = serverKey
      ? integrations.mcpServers.find(
          (s) => s.id.toLowerCase() === serverKey || s.name.toLowerCase().includes(serverKey)
        )
      : integrations.mcpServers.find((s) => s.enabled);

    if (!server) {
      return {
        ok: false,
        summary: '未找到可用的已启用 MCP Server，请先在设置中配置',
        modelPayload: { ok: false, error: '没有启用的 MCP Server' },
      };
    }
    let parsedArgs: Record<string, unknown> = {};
    if (typeof args.argsJson === 'string' && args.argsJson.trim()) {
      try {
        parsedArgs = JSON.parse(args.argsJson) as Record<string, unknown>;
      } catch {
        parsedArgs = {};
      }
    }
    const res = await callMcpTool({
      endpoint: server.endpoint,
      authHeader: server.authHeader,
      toolName: String(args.toolName || ''),
      args: parsedArgs,
    });
    return {
      ok: res.ok,
      summary: res.ok ? `MCP「${server.name}」执行成功` : res.error || 'MCP 执行失败',
      detail: res.result ? JSON.stringify(res.result).slice(0, 400) : undefined,
      modelPayload: { ok: res.ok, result: res.result, error: res.error },
    };
  }

  if (name === 'delegate_to_antigravity') {
    const prompt = String(args.prompt || '').trim();
    const res = await runAntigravityOnce({
      prompt,
      cwd: policy.activeWorkspace || undefined,
      model: args.model ? String(args.model) : undefined,
      permissionMode: policy.permissionMode,
    });
    return {
      ok: res.ok,
      summary: res.ok ? `Antigravity 执行完成 (${res.durationMs}ms)` : res.error || 'Antigravity 执行失败',
      detail: res.response?.slice(0, 600),
      modelPayload: { ok: res.ok, response: res.response, error: res.error },
    };
  }

  if (name === 'open_google_perk') {
    const perkId = (String(args.perkId || 'notebooklm') as GooglePerkId);
    const perk = PERK_MAP.get(perkId);
    const url = String(args.url || perk?.officialUrl || 'https://gemini.google.com/app');
    const title = String(args.title || perk?.name || 'Google 官方权益');
    const prompt = args.prompt ? String(args.prompt) : undefined;

    if (prompt) {
      await copyToClipboard(prompt);
    }

    ctx.onArtifact({
      type: 'perk-handoff',
      id: createId('handoff'),
      perkId,
      title,
      url,
      prompt,
      actionLabel: `在右侧面板打开 ${perk?.shortLabel ?? '官方界面'}`,
    });

    if (args.openNow && integrations.autoOpenCompanion) {
      ctx.onOpenCompanion(url, perk?.shortLabel ?? title);
    }

    return {
      ok: true,
      summary: prompt ? `已准备 ${perk?.shortLabel ?? title} 卡片并复制 Prompt` : `已生成 ${title} 快捷卡片`,
      modelPayload: { ok: true, url, perkId, promptCopied: Boolean(prompt) },
    };
  }

  return {
    ok: false,
    summary: `未知工具：${name}`,
    modelPayload: { ok: false, error: `未知工具 ${name}` },
  };
}
