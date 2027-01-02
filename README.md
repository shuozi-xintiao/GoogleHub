# GoogleHub

**在同一个桌面窗口里，让 AI 调用已连接的 Google 服务、修改项目文件、预览运行结果。**

[![CI](https://github.com/shuozi-xintiao/GoogleHub/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/shuozi-xintiao/GoogleHub/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/License-PolyForm_Noncommercial_1.0.0-242424)](LICENSE)

[下载发布版](https://github.com/shuozi-xintiao/GoogleHub/releases/latest) · [连接 Google 服务](docs/google-services.md) · [开发与打包](docs/development.md) · [反馈问题](https://github.com/shuozi-xintiao/GoogleHub/issues)

## 下载 GoogleHub v1.7.0

| 系统 | 处理器 | 下载（任选一种） |
| --- | --- | --- |
| Windows | x64 | [安装版 EXE](https://github.com/shuozi-xintiao/GoogleHub/releases/download/v1.7.0/GoogleHub-Setup.exe) · [免安装版 EXE](https://github.com/shuozi-xintiao/GoogleHub/releases/download/v1.7.0/GoogleHub-Portable.exe) |
| macOS | Apple Silicon（M 系列） | [DMG](https://github.com/shuozi-xintiao/GoogleHub/releases/download/v1.7.0/GoogleHub-1.7.0-mac-arm64.dmg) · [ZIP](https://github.com/shuozi-xintiao/GoogleHub/releases/download/v1.7.0/GoogleHub-1.7.0-mac-arm64.zip) |
| macOS | Intel | [DMG](https://github.com/shuozi-xintiao/GoogleHub/releases/download/v1.7.0/GoogleHub-1.7.0-mac-x64.dmg) · [ZIP](https://github.com/shuozi-xintiao/GoogleHub/releases/download/v1.7.0/GoogleHub-1.7.0-mac-x64.zip) |
| Linux | x64 | [AppImage](https://github.com/shuozi-xintiao/GoogleHub/releases/download/v1.7.0/GoogleHub-1.7.0-linux-x86_64.AppImage) · [DEB](https://github.com/shuozi-xintiao/GoogleHub/releases/download/v1.7.0/GoogleHub-1.7.0-linux-amd64.deb) |

[v1.7.0 更新日志](CHANGELOG.md) · [完整发布页](https://github.com/shuozi-xintiao/GoogleHub/releases/tag/v1.7.0)

> **下载后点 Star 有惊喜！** 在 [GitHub 仓库](https://github.com/shuozi-xintiao/GoogleHub) 右上角点亮 Star，再回到应用侧边栏选择「送一颗 Star → 我已点星，拆礼物」。安装版和免安装版都能参加，跳过不影响使用。

界面支持简体中文、英语、日语、韩语、西班牙语和法语。默认跟随系统，打开「设置 → 界面语言」即可切换，选择会保存在本机。

## 第一次使用

1. **启动桌面版。** 在上表中按系统和处理器选择一个版本。Windows 免安装版下载后可直接运行。
2. **选择对话引擎。** 本机已有 Antigravity 的用户，可先在终端执行 `agy login --status`，未登录时执行 `agy login`。也可在「设置 → Gemini API」填入密钥并「测试并保存」，或选择已完成登录的 Gemini CLI。
3. **开启输入框下方的「自动调度」。** 在对话中直接描述目标。想查看某项服务的连接状态，打开左侧「权益中心」。

### 试一次可核对的工具调用

使用已登录的 Antigravity，在新对话中发送：

> 查一下我的 Antigravity 模型组剩余额度，再查 https://www.youtube.com/watch?v=jNQXAC9IVRw 的标题和作者。只读取公开信息，不分析视频内容。

展开回复中的 **「工具调用」**，分别查看额度查询和视频信息请求的状态、摘要与返回值。公开视频应返回标题 *Me at the zoo*、作者 *jawed*。如果只有一段文字回答，没有相应工具记录，就没有证据表明这两项查询都执行了。

### 试一次边写边预览

在左下角选择一个空文件夹作为工作区，使用标准模式发送：

> 请直接在当前工作区创建 index.html，写一个带开始、暂停和重置按钮的倒计时页面。样式和脚本全部内嵌，不安装依赖。完成后检查按钮是否可用。

右栏会跟随生成中的代码和本轮文件变化，完成后尝试打开预览。点击「暂停跟随」可停在当前文件；手动编辑时用 `Ctrl+S` 保存。**聊天里的代码片段不等于已写入磁盘**，请在文件树中核对。

| 项目类型 | 预览方式 |
| --- | --- |
| HTML、SVG、Markdown | 直接预览；HTML 可引用项目内的相对路径资源 |
| Vite、Next.js、Astro | 已安装依赖时，自动选择本机端口、启动开发服务并连接 |
| 其他框架 | 可连接已有服务地址，或在「代码」页查看文件 |

自动预览不会安装依赖。只读模式不启动项目进程；启动开发服务会执行项目配置，请使用可信工作区。[预览排查与验证](docs/development.md#验证实时预览)

## 哪些服务能直接调用？

对话引擎负责决定调用什么，具体工具使用各自的凭据。**登录 Antigravity 不会同时授权 Drive、Notebook 和 Colab，顶栏额度也不是 Gemini API 余额。**

| 想做的事 | 实际调用 | 需要准备 |
| --- | --- | --- |
| 查账号和模型组配额 | 本机 Antigravity CLI | 已登录的 `agy` |
| 查公开视频标题和作者 | YouTube oEmbed | 公开视频链接，不要求 Gemini API Key |
| 分析视频内容、Nano Banana 生图、列出模型 | Gemini API | API Key 和相应模型访问权限 |
| 生成 MP4 | Gemini Omni，结果保存到下载目录 | 官方 Gemini API Key，与 Flow 网页额度分开 |
| 查 Drive 容量、列文件、新建文本 | Google Drive API | 单独授权，仅列出应用可见的文件 |
| 管理笔记本、添加来源、基于资料问答 | Gemini Notebook MCP | 单独授权 Notebook |
| 查算力、创建运行时、执行 Python | Colab MCP | 单独授权 Colab；生成本地 `.ipynb` 不等于执行 |
| 使用其他工具 | 自定义 MCP 服务 | 启用支持 Streamable HTTP 的服务 |

服务通过 CLI、API 或 MCP 调用。首次 OAuth 授权会打开系统浏览器；右栏「网页」仅供手动浏览，不参与工具执行。工作台不需要控制鼠标、键盘或屏幕。

**如何判断调用成功？** 「查服务」只查工具目录，「测试」验证一项具体请求。权益中心的成功次数不包括连接测试、打开网页或生成本地笔记本，也不是服务商账单。详见[授权步骤、示例与常见问题](docs/google-services.md)。

## 工作台速查

| 操作 | 入口 |
| --- | --- |
| 新建对话 / 搜索对话与指令 | `Ctrl+N` / `Ctrl+K` |
| 选择指令或服务 | 输入 `/` 或 `@`；也可在权益中心点击「在对话中使用」 |
| 调整引擎、模型、思考等级与权限 | 输入框下方的模型选择与调节按钮，选项随引擎变化 |
| 多角色讨论、复用常用指令、查看生成结果 | 左侧「智能体群聊」「自动化任务」「作品库」 |
| 改主题、调整代码海或选择本地图片和视频背景 | `Ctrl+,` →「外观」 |
| 设置默认工作区、托盘行为、导入导出 | 「设置 → 桌面与数据」 |
| 全局显示或隐藏窗口 | 默认 `Alt+Shift+G` |

## 开发与贡献

使用 Node.js 22 和 npm。在仓库根目录运行以下命令可检查代码、导出前端并启动 Electron：

```powershell
npm ci
npm run check
npx electron .
```

[开发指南](docs/development.md) 包含热更新、目录结构、手动验收和跨平台打包流程。提交问题时请附上版本或提交号、操作系统、引擎和脱敏后的工具错误，不要附带 OAuth 文件、密钥或完整备份。

## 许可与联系

本项目采用 [PolyForm Noncommercial License 1.0.0](LICENSE)，**仅限非商业使用**。请保留许可与相关声明。商业授权请联系作者。

GoogleHub 是独立社区项目，与 Google LLC 及其关联公司无隶属、合作或背书关系。各产品名称和商标归各自权利人所有。

### 用户反馈与联系

问题反馈、功能建议可扫码进群，或发邮件至 [liu655305@gmail.com](mailto:liu655305@gmail.com)。

| GoogleHub 用户反馈群 | 作者微信 |
| :---: | :---: |
| <img src="./docs/wechat-group.jpg" alt="GoogleHub 用户反馈群二维码" width="300" /> | <img src="./docs/wechat-qr.jpg" alt="作者微信二维码" width="240" /> |

群二维码在 1 月 9 日前有效，过期后请联系作者获取新邀请。
