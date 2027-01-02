# 开发与打包

[返回首页](../README.md) · [账号与工具验证](google-services.md)

## 在本机运行

使用 Git、Node.js 22 和 npm。以下命令使用 PowerShell，工作目录为克隆后的仓库根目录。已有仓库可跳过前两行。

```powershell
git clone https://github.com/shuozi-xintiao/GoogleHub.git
cd GoogleHub
npm ci
npm run check
npx electron .
```

`npm run check` 依次执行 ESLint、TypeScript 类型检查和 Next.js 静态构建。成功后生成 `out/`。未设置 `ELECTRON_DEV_URL` 时，Electron 从 `app://hub/` 加载这份静态导出，不需要另启 Web 服务。更改前端后需重新构建，或使用下面的热更新方式。

### 联调桌面功能

在第一个终端启动 Next.js：

```powershell
npm run dev
```

在仓库根目录打开第二个终端，使用上一步实际输出的本地地址：

```powershell
$env:ELECTRON_DEV_URL = "http://localhost:3000"
npx electron .
```

前端改动由 Next.js 热更新。修改主进程或 preload 后，从托盘退出应用再重启 Electron。仅在浏览器打开开发地址适合检查布局，不能验证本机 CLI、OAuth、目录监听和项目进程。

要切回静态导出，在第二个终端退出应用后执行：

```powershell
Remove-Item Env:ELECTRON_DEV_URL -ErrorAction SilentlyContinue
npm run build
npx electron .
```

## 代码入口

| 要修改的行为 | 从这里开始 |
| --- | --- |
| 对话状态与单轮请求 | [chat-turn.ts](../src/store/chat-turn.ts) · [状态存储](../src/store/use-agent-store.ts) |
| 选择工具、执行并回传结果 | [路由](../src/lib/agent/perk-router.ts) · [编排](../src/lib/agent/orchestrator.ts) · [本地引擎](../src/lib/agent/local-turn.ts) · [工具执行](../src/lib/agent/agent-tools.ts) |
| Google 服务名称、操作和凭据 | [卡片与指令](../src/data/google-perks.ts) · [工具定义](../src/lib/agent/google-tools.ts) · [OAuth](../electron/google-auth.cjs) · [服务调用](../electron/google-services.cjs) |
| Electron 窗口、IPC 与引擎 | [主进程](../electron/main.cjs) · [preload](../electron/preload.cjs) · [CLI](../electron/engines.cjs) |
| 通用请求与外部 MCP | [HTTP](../shared/http.cjs) · [Gemini](../shared/gemini.cjs) · [MCP](../shared/mcp.cjs) |
| 实时编辑与预览 | [流式代码](../src/lib/agent/live-code.ts) · [右栏](../src/components/studio/companion.tsx) · [文件监听](../electron/live-workspace.cjs) · [预览进程](../electron/preview.cjs) |
| 设置、备份和迁移 | [设置面板](../src/components/studio/settings.tsx) · [持久化](../src/lib/hub-state.ts) · [导入导出](../src/lib/storage-io.ts) |

**新增服务时**，先确认执行端能返回真实结果，再接入工具定义、调度和权益中心。将只读探测和写操作分开，验证取消、缺少授权和服务报错不会显示为成功。仅增加卡片或网页链接不会给模型新增执行能力。

## 验证实时预览

使用单独的测试目录，不要在 GoogleHub 源码目录中运行生成文件的示例。

1. **静态项目**：选空文件夹，运行[首页倒计时示例](../README.md#试一次边写边预览)。检查右侧是否显示代码，再核对磁盘上的 `index.html`。在预览中实际点击开始、暂停和重置。
2. **跟随与编辑**：让模型修改按钮样式，点击「暂停跟随」，检查面板是否保留当前视图。手动修改文件并用 `Ctrl+S` 保存，确认已写回磁盘。
3. **框架项目**：选择已装好依赖的 Vite、Next.js 或 Astro 项目，修改一个页面。预览器会从变更文件的目录向工作区根目录查找 `package.json` 及框架入口，在 `127.0.0.1` 上分配端口。确认不需要手填地址，关闭面板或切换工作区后检查服务退出。
4. **受限场景**：在仅只读模式下确认不会启动新项目进程。缺少依赖时应提示安装，而不是自动安装。先在目标项目中使用它自己的包管理器完成安装，再重试。

若没有看到预期文件，区分以下情况：

- **代码片段**来自回复的代码块，可以下载副本，不代表磁盘已更新。
- **本轮修改**来自工作区文件事件。其他编辑器同时写入也可能出现在列表里。实时监听跳过超过 1 MB 的文件；[手动编辑器](../electron/workspace.cjs) 支持不超过 2 MB 的 UTF-8 文本文件。
- **预览**依赖可识别的入口。独立脚本、未安装框架依赖或缺少入口的项目，不一定能渲染页面。手动切换、关闭面板或存在未保存的编辑时，也要检查跟随状态。

## 验证工具调用

先运行[双工具示例](../README.md#试一次可核对的工具调用)，核对两项独立的工具记录。再按[服务检查表](google-services.md#2-连接云端服务)验证已授权的只读请求。对比调用前后的权益次数：查服务、连接测试和访问网页不应增加次数。云端写入、运行时创建和媒体生成需单独验收，不属于构建检查。

## 验证多语言与 Star 入口

1. 在「设置 → 界面语言」切换六种语言，检查导航、对话、工具与预览面板。重启后确认选择保留，再切回「跟随系统」。界面文案来自 [语言表](../src/data/ui-locales.json)，不要翻译用户输入和文件内容。
2. 在 Windows 安装向导中选择语言。完成页的 Star 选项应默认不勾选，跳过时不应打开 GitHub。安装向导文案见 [installer.nsh](../build/installer.nsh)。
3. 在安装版和免安装版的侧边栏打开「送一颗 Star」。验证可取消、可前往项目仓库，且仅在用户主动确认后揭晓礼物。此流程不读取 GitHub 登录状态。

## 打包与发布

### Windows x64

在完成 `npm ci` 后执行：

```powershell
$env:CSC_IDENTITY_AUTO_DISCOVERY = "false"
npm run build:exe
```

此命令生成图标、构建静态前端，再运行 electron-builder。上例关闭自动查找签名证书，适用于本地无证书构建。输出位于 `release/`：

| 文件 | 用途 |
| --- | --- |
| `GoogleHub-Portable.exe` | 直接运行，无需安装 |
| `GoogleHub-Setup.exe` | NSIS 安装程序，可选择安装目录 |

仅需重新生成心跳图标时运行 `npm run build:icon`。图标生成器见 [generate-icon.mjs](../scripts/generate-icon.mjs)。

### GitHub Actions

- [CI](../.github/workflows/ci.yml)：向 `main` 推送或提交针对 `main` 的 PR 时，在 Ubuntu 上执行 `npm ci` 和 `npm run check`。它不启动桌面应用，不登录用户账号，也不发布安装包。
- [跨平台构建](../.github/workflows/release.yml)：由 `v*` 标签或手动触发，分别在 Windows、macOS 和 Linux 构建。仅当运行所用的引用是 `v*` 标签时才上传到 GitHub Release。
- [打包配置](../package.json)：Windows x64 生成便携版和安装包；macOS arm64 / x64 生成 DMG 与 ZIP；Linux x64 生成 AppImage 与 DEB。实际下载文件以 [Releases](https://github.com/shuozi-xintiao/GoogleHub/releases) 为准。

**提交前**运行 `npm run check` 和 `git diff --check`。在 PR 中分别写明自动检查、桌面端手动验证和未覆盖的外部服务。不要提交 `out/`、`release/`、OAuth 客户端 JSON、授权记录或包含个人数据的截图。
