<div align="center">

# GoogleHub

**Google 服务、AI 工具和本地开发桌面工作台**

极简桌面工作台· 一句话调度已连接的 Google 服务 + 本地代码工作区 + MCP 服务

[![License: PolyForm Noncommercial 1.0.0](https://img.shields.io/badge/License-PolyForm_Noncommercial_1.0.0-111111.svg)](./LICENSE)
[![Platform: Windows | macOS | Linux](https://img.shields.io/badge/Platform-Windows_%7C_macOS_%7C_Linux-111111.svg)](https://github.com/shuozi-xintiao/GoogleHub/releases)
[![Stack: Electron + Next.js](https://img.shields.io/badge/Stack-Electron_45_%2B_Next.js_16-111111.svg)](#从源码运行与打包)
[![Usage: Non-Commercial Only](https://img.shields.io/badge/Usage-Non--Commercial_Only-dc2626.svg)](#开源协议不可商用与免责声明)

</div>

> [!CAUTION]
> **不可商用声明**：本项目采用 **[PolyForm Noncommercial License 1.0.0](./LICENSE)** 开源（SPDX: `PolyForm-Noncommercial-1.0.0`）。
> **个人自用与学习永久免费开源，限制商用只是为了防止闲鱼/微商倒卖安装包和套壳收费。** 严禁任何形式的商业用途（包括但不限于出售源码/安装包、包装为付费软件/SaaS/代部署服务、用于企业内部商业生产环境等）。

---

## 目录

- [项目简介与安全边界](#项目简介与安全边界)
- [快速下载与安装](#快速下载与安装)
- [三大执行引擎配置教程](#三大执行引擎配置教程)
- [核心功能与使用指南](#核心功能与使用指南)
  - [自主权益调度（Auto Perk Router）](#自主权益调度auto-perk-router)
  - [斜杠指令对照表](#斜杠指令对照表)
  - [三级权限模式](#三级权限模式)
  - [官方网页伴随面板](#官方网页伴随面板)
  - [MCP 服务接入教程](#mcp-服务接入教程)
  - [本地隐私与数据备份](#本地隐私与数据备份)
- [快捷键与桌面体验](#快捷键与桌面体验)
- [从源码运行与打包](#从源码运行与打包)
- [常见问题（FAQ）](#常见问题faq)
- [开源协议（不可商用）与免责声明](#开源协议不可商用与免责声明)
- [欢迎参与贡献与维护](#欢迎参与贡献与维护)
- [联系作者](#联系作者)

---

## 项目简介与安全边界

Google AI Pro、Antigravity、各项 Google API 和第三方 MCP 分别授权与计费。登录一个产品不表示已开通其他产品的 API。

**GoogleHub** 把这些权益、本地代码工作区与外部 MCP 工具整合进一个极简的 **Agent-First 单画布桌面客户端**：你只需在输入框描述需求，Agent 会自动判断并组合最合适的工具与权益完成任务。

### 合规与账号安全原则

- **零逆向 / 零抓取**：不抓取 Cookie，不破解或逆向任何非官方网页接口。
- **零内置凭据**：不内置任何 API Key、Token 或账号信息。
- **工具调用**：宿主使用已登录的本机 CLI、Gemini API Key、Google Desktop OAuth 或已配置的 MCP 服务。执行路径不依赖网页面板和桌面自动化。
- **本地连接**：应用从 app://hub 加载。主动发起 Google 授权时临时监听 127.0.0.1 随机端口；项目预览也可启动本地服务。

---

## 快速下载与安装

前往 **[GitHub Releases](https://github.com/shuozi-xintiao/GoogleHub/releases)** 下载最新版安装包。从 `v1.1.0` 起已配置 **GitHub Actions 云端自动构建**，每次推送版本标签会自动产出 **Windows + macOS + Linux** 三端安装包：

| 平台 | 文件 | 说明 |
|---|---|---|
| **Windows (x64)** | `GoogleHub-Portable.exe` | 绿色免安装版：双击即用、适合 U 盘或临时试用 |
| **Windows (x64)** | `GoogleHub-Setup.exe` | 标准安装版：自动创建桌面/开始菜单快捷方式与卸载项，启动更快 |
| **macOS (Apple Silicon / Intel)** | `GoogleHub-*-mac-arm64.dmg` / `x64.dmg`（及 `.zip`） | 拖拽到「应用程序」即可，原生 `hiddenInset` 标题栏体验 |
| **Linux (x64)** | `GoogleHub-*-linux-x64.AppImage` / `.deb` | `AppImage` 免安装直跑，`.deb` 适合 Ubuntu / Debian |

> [!TIP]
> **桌面工作台**
> - 输入框右下角可选择引擎和模型，点调节图标设置调度偏好与权限。
> - 输入 `/` 或 `@` 快速调用权益，`Ctrl+K` 搜索对话、指令和服务。
> - 智能体群聊支持点名、续聊和汇总共识。作品库集中显示生成的图片、笔记本和网页卡片。
>
> 尊重系统 `prefers-reduced-motion` 设置。

> [!TIP]
> **Windows SmartScreen「已保护你的电脑」提示说明**
> 本项目为个人非商用开源项目，未购买商业代码签名证书。首次运行 `.exe` 时若出现蓝色拦截弹窗，点击 **「更多信息」→「仍要运行」** 即可；所有跨平台包均由公开透明的 [.github/workflows/release.yml](./.github/workflows/release.yml) 构建，你也可以按照下方 [从源码运行与打包](#从源码运行与打包) 自行构建。

---

## 三大执行引擎配置教程

在聊天输入框右下角即可随时切换执行引擎：

| 引擎 | 是否需要 API Key | 特点与适用场景 |
|---|---|---|
| **Antigravity (`agy`)**（默认推荐） | **不需要** | 直接复用本机官方 `agy` 登录态，支持流式输出、多轮会话、切换模型与查看实时配额条 |
| **Gemini API (AI Studio)** | 需要自填官方 Key | 完整原生 Function Calling 工具链（8 类工具），直连官方 API 或自定义代理 Base URL |
| **Gemini CLI** | 按官方 CLI 要求 | 优先调用本机 `@google/gemini-cli`，未安装时支持一键安装或自动 `npx` 兜底 |

### 1. Antigravity（`agy`）

1. 确保本机已安装并登录官方 Antigravity（`agy`）。
2. 打开 GoogleHub，默认即处于 `Antigravity` 引擎，自动检测本机 `agy` 可执行文件、模型列表与实时账户配额。
3. 直接选择模型（如 Gemini 系列）与权限模式即可开始对话，无需填写 API Key。

### 2. Gemini API（Google AI Studio）

1. 前往 **Google AI Studio** 申请官方 Gemini API Key（`AIza...`）。
2. 点击 GoogleHub 左下角 **设置 → Gemini API**：
   - 填入你的 **Gemini API Key**。
   - 点击「同步可用模型」，选择当前 API 服务返回的对话模型，再保存。未同步时提供内置候选列表。
   - 如网络需要代理转发，可选填 **自定义代理 Base URL**（默认官方 `https://generativelanguage.googleapis.com`）。
3. 点击 **测试连通性**，确认返回延迟后点击 **保存**。

内置的 8 类官方 Function Calling 工具：
- `generate_image`：Nano Banana 原生生图并内嵌预览/保存 PNG
- `analyze_youtube_video`：YouTube 视频链接内容理解与要点提炼
- `create_colab_notebook`：生成完整可运行的 `.ipynb` 笔记本
- `run_local_command`：在当前工作区执行 PowerShell / `git` / CLI 命令
- `manage_workspace_file`：读写当前工作区文件（安全限制在工作区根目录内）
- `call_mcp_tool`：调用已启用的外部 MCP 服务工具
- `delegate_to_antigravity`：把复杂编码任务委派给本地 Antigravity
- `google_service`：查询配额、公开视频信息、Drive、Notebook、Colab、可用模型及视频生成。

### 3. Gemini CLI

1. 若本机尚未安装 `@google/gemini-cli`，在引擎选择处点击一键安装即可；也可手动运行：
   ```powershell
   npm install -g @google/gemini-cli
   ```
2. 即使未全局安装，GoogleHub 也支持通过 `npx --yes @google/gemini-cli` 自动兜底调用。

---

## 核心功能与使用指南

### 自主权益调度（Auto Perk Router）

普通对话中，Antigravity、Gemini CLI 与 Gemini API 共用服务执行器。宿主验证工具名称、执行服务请求、检查返回结果并将结果回传模型。默认启用；关闭自动调度可停用此路径。示例：「查一下 Gemini 模型每周剩余百分比，再查 https://www.youtube.com/watch?v=jNQXAC9IVRw 的标题和作者。」展开对话中的工具记录可核对结果。

1. **无需新密钥**：已登录的 Antigravity 可进行对话、调用本地工具和查询账号使用情况。YouTube oEmbed 只查公开视频元数据，不分析视频。
2. **Gemini API**：设置 → Gemini API。生图、视频理解、Gemini Omni 视频生成和模型列表使用 API Key。视频使用官方服务并写入下载目录，非 Flow 网页额度。不同模型有各自开通与计费条件。
3. **Drive、Gemini Notebook、Colab**：在 Google Cloud 项目启用所需 API（drive.googleapis.com、notebook.googleapis.com、colaboratory.googleapis.com）并按需启用远程 MCP。创建桌面应用 OAuth 客户端后下载 JSON，进入权益中心，按服务点击「连接」并选择文件，用目标账号确认一次。Notebook 预览需个人账号并已完成产品初始化。仅本机加密保存刷新凭据，不写入会话或备份。「断开」清除本地记录，撤销授权需在 Google 账号管理中完成。
4. **权限**：Drive 只请求 drive.file（限本应用创建或由用户共享给本应用的文件）；Notebook 支持列举、创建、添加来源和基于来源提问；Colab 支持查询订阅与规格、创建运行时及执行 Python。云端写入、创建计算资源、运行代码和视频生成需确认。不要将敏感文件交给不受信任的引擎。工具结果将回传当前对话模型。
5. **验证**：「查服务」只读公开工具目录。「测试」调用实际查询，不消耗生成额度。工具失败、本地 .ipynb、网页访问不计入云端成功次数。旧版混合计数从新版本起重置，不移除历史对话。

### 斜杠指令对照表

在输入框键入 `/` 可快速唤起常用指令，精准路由到对应权益：

| 指令 | 用途 |
|---|---|
| `/YouTube` | 解析 YouTube 视频链接，提取核心架构与代码思路 |
| `/NanoBanana` | 调用 Nano Banana 生成图片、封面、海报或 UI 概念图 |
| `/Colab` | 生成可在 Google Colab 云端 GPU 运行的 `.ipynb` 笔记本 |
| `/NotebookLM` | 创建笔记本、添加来源、查询资料 |
| `/Flow` | Gemini Omni 视频生成（独立 API，不是 Flow 网页） |
| `/Antigravity` | 在本地工作区读写文件、排查问题或运行构建测试 |
| `/MCP` | 调度已连接的外部 MCP Server 工具 |

### 三级权限模式

在输入框工具栏可按任务风险随时切换：

| 模式 | 行为说明 |
|---|---|
| **仅只读** | 禁止写入本地文件与执行终端命令，适合代码阅读、分析与方案咨询 |
| **标准模式**（默认） | 允许读写当前工作区文件，避免未经确认的破坏性删除操作 |
| **完全权限** | 允许执行工作区命令与文件读写（请仅在可信工作区使用） |

### 官方网页伴随面板

网页为可选手动浏览功能，不参与自动调度：
- 使用独立持久化分区 Electron `<webview partition="persist:google-hub">`，登录一次即可保持会话状态。
- 支持一键切换 YouTube、NotebookLM Plus、Flow / Veo、Google Colab、Google Drive 与 AI Studio。
- 全程在官方网页内操作，**不读取、不上传你的登录 Cookie**。

### MCP 服务接入教程

1. 打开 **设置 → MCP 服务**。
2. 填写：
   - **名称**：如 `colab-mcp`、`drive-mcp` 或 `github-mcp`
   - **传输协议**：使用 Streamable HTTP（JSON 或 SSE 响应）；本地 stdio 工具需另配 HTTP 桥接
   - **Endpoint 地址**：如 `http://localhost:3100/mcp`
   - **Authorization Header**（可选）：如服务需要鉴权可在此填入
3. 点击 **添加节点** → 启用开关 → 点击 **检测**，连通后会自动拉取并展示 `discoveredTools` 工具列表，Agent 在后续对话中即可自主发现并调度这些工具。

### 本地隐私与数据备份

- 所有会话记录、工作区列表、权益使用统计、API Key 与 MCP 鉴权头**仅保存在你本机的浏览器/Electron 存储中**（不会上传至任何第三方服务器）。
- 在 **设置 → 外观与桌面** 中支持：
  - **导出备份**：默认清除 Gemini API Key 与 MCP 鉴权头。备份仍包含会话、工作区路径及生成的内容，分享前请检查。
  - **导入备份**：支持 GoogleHub 和旧版 `google-ai-pro-hub` 的 JSON 备份。导入脱敏备份时，仅在 Gemini Base URL 一致、或 MCP 服务 ID 和地址均一致时沿用对应的本地密钥。
  - **数据目录**：一键打开本地 Electron `userData` 目录。
  - **重置**：一键恢复出厂默认状态。

---

## 快捷键与桌面体验

- **`Alt + Shift + G`**：全局唤起 / 隐藏 GoogleHub 窗口
- **系统托盘**：默认关闭窗口后最小化到托盘驻留后台，右键托盘图标可快速打开、新建对话或彻底退出
- **双主题切换**：默认清爽浅色主题，在设置中可一键切换至深色黑曜石主题
- **静默权益全景**：记录各项权益的使用次数与近期闲置状态，提供轻量化体验建议

---

## 从源码运行与打包

### 环境要求

- **操作系统**：Windows 10 / 11（x64）
- **Node.js**：`>= 20`（推荐 LTS 或 v22+）
- **npm**：`>= 10`
- **Git**

### 开发与构建命令（PowerShell）

```powershell
# 1. 克隆仓库
git clone https://github.com/shuozi-xintiao/GoogleHub.git
cd GoogleHub

# 2. 安装依赖
npm install

# 3. 启动 Web 开发调试（如需调试桌面壳请配合 Electron 启动）
npm run dev

# 4. 执行与 CI 一致的 ESLint、TypeScript 和 Next.js 静态导出检查
npm run check

# 5. （可选）重新生成应用图标
npm run build:icon

# 6. 打包 Windows EXE（无代码签名证书时跳过自动签名发现）
$env:CSC_IDENTITY_AUTO_DISCOVERY="false"
npx electron-builder --win
```

打包完成后，输出产物位于 `release/` 目录：
- `release/GoogleHub-Portable.exe`（免安装绿色版）
- `release/GoogleHub-Setup.exe`（标准安装版）
- `release/win-unpacked/GoogleHub.exe`（免打包运行目录）

### 项目目录结构

```text
GoogleHub/
├── build/                      # 应用图标资源（icon.ico / icon.png）
├── electron/
│   ├── main.cjs                # 应用生命周期、窗口、托盘、app://hub 协议
│   ├── engines.cjs             # 本地引擎检测、流式输出与同步任务
│   ├── processes.cjs           # 可执行文件定位与进程输出捕获
│   ├── requests.cjs            # 按窗口和请求 ID 管理取消与清理
│   ├── providers.cjs           # Gemini / MCP 的 IPC 入口
│   ├── terminal.cjs            # 终端与命令执行
│   ├── workspace.cjs           # 工作区路径和文件操作
│   └── preload.cjs             # 安全隔离 Preload 桥接层
├── shared/                     # Web 与 Electron 共用的 HTTP、Gemini、MCP 客户端
├── scripts/
│   └── generate-icon.mjs       # 混合 ICO/PNG 图标生成脚本
├── src/
│   ├── app/                    # Next.js 16 App Router 页面与全局样式
│   ├── components/studio/      # 桌面框架、输入与消息、群聊、权益、作品库及设置
│   ├── data/                   # 权益、模型选项与群聊角色
│   ├── hooks/                  # 运行生命周期、桌面环境与引擎检测
│   ├── lib/
│   │   ├── agent/              # 引擎编排、工具、权益路由和产物生成
│   │   ├── hub-state.ts        # 默认值、持久化快照、恢复与密钥匹配
│   │   ├── desktop-bridge.ts   # 前端与 Electron IPC 通信封装
│   │   └── storage-io.ts       # 配置导出/导入与脱敏逻辑
│   ├── store/                  # Zustand 状态管理、单聊和群聊的消息更新
│   └── types/                  # TypeScript 类型定义与 Electron Bridge 声明
├── LICENSE                     # PolyForm Noncommercial License 1.0.0
├── package.json
└── README.md
```

---

## 常见问题（FAQ）

**Q1：我没有申请 Gemini API Key，可以直接用吗？**
可以。只要本机已安装并登录官方 `Antigravity (agy)`，默认引擎开箱即用，无需 API Key；也可以直接通过右侧官方伴随面板登录并使用网页端权益。

**Q2：国内网络环境连不上 Google / Gemini API 怎么办？**
- 如果使用 `Gemini API` 引擎，可在 **设置 → Gemini API → 自定义代理 Base URL** 中填入你自己的可用反向代理地址。
- 如果使用本机代理客户端（如 Clash），确保系统代理或终端环境变量（`HTTP_PROXY` / `HTTPS_PROXY`）指向对应本地端口。

**Q3：运行 `.exe` 时 Windows 提示“未知发布者 / 已保护你的电脑”安全吗？**
这是因为个人开源项目没有付费购买商业 EV/OV 代码签名证书，属于常见提示。点击 **「更多信息」→「仍要运行」** 即可正常启动，或者你也可以直接从本仓库源码自行运行 `npx electron-builder --win` 打包。

**Q4：如何彻底清理本机保存的所有聊天记录、配置与登录 Cookie？**
1. 在 **设置 → 外观与桌面** 中点击 **重置** 清空应用内配置与会话。
2. 如需连同右侧伴随面板的网页登录 Cookie 一起清除，退出软件后删除 `%APPDATA%\googlehub`（或旧版 `%APPDATA%\google-ai-pro-hub`）文件夹即可。

**Q5：为什么不能直接把网页端会员额度“逆向抽出来”当 API 用？**
非官方逆向代理或抓取 Cookie 存在严重的封号与安全风险。GoogleHub 坚持只走官方 CLI、官方 API Key 和官方独立 `<webview>` 登录态，保证账号长期安全。

---

## 开源协议（不可商用）与免责声明

本项目基于 **[PolyForm Noncommercial License 1.0.0](./LICENSE)** 开源（SPDX: `PolyForm-Noncommercial-1.0.0`）。

- **允许**：
  - 个人学习、研究、技术交流与非商业自用；
  - 非营利性测试与二次修改（须保留原协议文件与本非商用声明）。
- **严禁**：
  - **任何形式的商业用途**；
  - 出售本项目源码、安装包或修改后的衍生版本；
  - 将本项目包装为付费软件、收费会员服务、商业 SaaS 或收取部署/代搭/咨询费用；
  - 在企业、机构或团队的商业生产环境中投入使用。

如需商业授权，请先联系仓库维护者获取书面许可。

### 免责声明

GoogleHub 为独立社区开发的非官方桌面工作台，与 Google LLC 及其关联公司无任何隶属、背书或合作关系。文中提及的 Google、Gemini、Antigravity、Colab、NotebookLM、Veo、Flow、YouTube、Google Drive 等名称及商标均归其各自所有者所有。

---

## 欢迎参与贡献与维护

GoogleHub 刚刚起步，**非常欢迎各位开发者一起参与维护与共建**！无论你是想修 Bug、补功能还是适配新平台，都欢迎直接 Fork 并提交 Pull Request 或提 Issue：

- **平台适配**：macOS / Linux 桌面打包与系统快捷键适配
- **引擎与工具扩展**：新增更多 Google 权益联动、MCP 工具模板、自动化工作流与插件机制
- **UI / 交互打磨**：主题细节、快捷指令扩展、国际化（英文 README / 多语言界面）
- **问题反馈**：遇到任何 Bug、兼容性问题或新点子，欢迎在 [Issues](https://github.com/shuozi-xintiao/GoogleHub/issues) 留言或加下方微信交流

> 提交代码前请先运行 `npm run check` 确保构建通过，并遵守本项目的 [PolyForm Noncommercial License 1.0.0](./LICENSE) 协议。

---

## 联系作者

问题反馈、功能建议或商业授权咨询，欢迎微信扫码联系：

<p>
  <img src="./docs/wechat-qr.jpg" alt="作者微信二维码" width="240" />
</p>

### 右侧开发工作台

- **代码**：选择工作区后浏览目录，打开 UTF-8 文本文件（最大 2 MB）。用 Ctrl+S 保存；只读模式禁用文件编辑。如果文件已被外部改动，先复制修改，再刷新项目。
- **预览**：支持独立 HTML、SVG 和 Markdown。HTML 可加载项目内的相对 CSS 和 JS；已安装依赖的 Vite、Next.js、Astro 项目会自动分配回环端口、启动服务并连接。也可选填已有服务地址。
- **网页**：YouTube、Colab 等网站集中在这里。拖动左侧分隔线调整宽度，双击恢复。
- 聊天中的代码块可以在面板中打开。片段和 HTML 草稿保存在当前窗口内，使用下载按钮保存副本。

### 实时跟随与桌面操作

- 会话生成代码时，右栏显示流式代码块。选定工作区后，写入本地文件时以磁盘变更为准（单文件最多 1 MB）；同一时间其他程序写入的源码也可能出现在列表。关闭面板、手动切换或暂停跟随可结束本轮跟随。已有未保存修改时不会替换编辑内容。
- 完成后自动查找静态入口或项目开发服务器。只在受信任的项目中使用：启动开发服务器会执行项目自身的框架配置。不会自动安装依赖。只读模式不会启动新的服务。关闭面板或切换项目会停止应用启动的服务。
- 顶栏显示本机 Antigravity 的 Google 登录标识和模型组剩余额度，点击查看各时段及重置时间。这不是 Gemini API 账单或余额。
