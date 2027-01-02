import type { AgentArtifact, GooglePerkId, IntegrationSettings, PermissionMode } from '@/types';
import { createNotebook, extractYoutubeId } from './artifacts';
import { failed, googleTool, services } from './google-tools';
import {
  analyzeYoutubeWithGemini,
  callMcpTool,
  generateNanoBananaImage,
  listWorkspaceFiles,
  readWorkspaceFile,
  runAntigravityOnce,
  runLocalCli,
  writeWorkspaceFile,
} from '@/lib/desktop-bridge';
import { createId } from '@/lib/utils';

export function mapToolToPerk(name: string): GooglePerkId {
  if (name === 'generate_image') return 'nano-banana';
  if (name === 'analyze_youtube_video') return 'youtube';
  if (name === 'create_colab_notebook') return 'colab';
  if (name === 'run_local_command' || name === 'manage_workspace_file' || name === 'delegate_to_antigravity') return 'local-dev';
  if (name === 'call_mcp_tool') return 'mcp';
  return services[name]?.[0] ?? 'local-dev';
}

export function formatToolTitle(name: string, args: Record<string, unknown>): string {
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
    default:
      return services[name]?.[1] ?? name;
  }
}

export async function executeAgentTool(
  name: string,
  args: Record<string, unknown>,
  integrations: IntegrationSettings,
  policy: { permissionMode: PermissionMode; activeWorkspace: string },
  ctx: {
    onArtifact: (art: AgentArtifact) => void;
    signal?: AbortSignal;
  }
): Promise<{
  ok: boolean;
  summary: string;
  detail?: string;
  modelPayload: Record<string, unknown>;
}> {
  if (Object.hasOwn(services, name)) return googleTool(name, args, integrations, policy.permissionMode === 'readonly', ctx.signal);
  if (['generate_image', 'analyze_youtube_video'].includes(name) && (!integrations.gemini.enabled || !integrations.gemini.apiKey)) {
    return failed('请先在设置中配置 Gemini API Key，Antigravity 登录不提供该 API 密钥');
  }
  if (name === 'generate_image') {
    const prompt = String(args.prompt || '').trim();
    if (!prompt) return failed('缺少图片描述');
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
    let host: string;
    try { host = new URL(url).hostname; } catch { return failed('请输入完整的 YouTube 链接'); }
    if (!['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(host) || !extractYoutubeId(url)) return failed('无效的 YouTube 视频链接');
    const res = await analyzeYoutubeWithGemini({
      apiKey: integrations.gemini.apiKey,
      baseUrl: integrations.gemini.baseUrl,
      model: integrations.gemini.defaultModel,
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
    if (!Array.isArray(args.cells) || !args.cells.length) return failed('缺少笔记本单元格');
    const notebook = createNotebook(
      String(args.title || 'Colab Notebook'),
      String(args.filename || 'colab_task.ipynb').trim(),
      Array.isArray(args.cells) ? args.cells : []
    );
    ctx.onArtifact(notebook);
    const { filename, cellCount } = notebook;
    return {
      ok: true,
      summary: `已生成本地 ${filename}（${cellCount} 个单元格），未运行 Colab`,
      modelPayload: { ok: true, filename, cellCount, cloudExecuted: false },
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
    if (policy.permissionMode === 'readonly') return failed('只读模式下禁用自定义 MCP 执行');
    const serverKey = String(args.serverNameOrId || '').trim().toLowerCase();
    const server = integrations.mcpServers.find((candidate) =>
      candidate.enabled && (!serverKey ||
        candidate.id.toLowerCase() === serverKey ||
        candidate.name.toLowerCase() === serverKey)
    );

    if (!serverKey && integrations.mcpServers.filter(item => item.enabled).length > 1) return failed('请指定明确的 MCP 服务名称或 ID');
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
        return failed('MCP 工具参数不是有效 JSON');
      }
    }
    if (!parsedArgs || typeof parsedArgs !== 'object' || Array.isArray(parsedArgs)) return failed('MCP 参数必须为对象');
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

  return {
    ok: false,
    summary: `未知工具：${name}`,
    modelPayload: { ok: false, error: `未知工具 ${name}` },
  };
}
