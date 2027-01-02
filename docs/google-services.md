# 连接 Google 服务

[返回首页](../README.md) · [开发与打包](development.md)

先选一个**对话引擎**，再按任务连接**工具**。例如，Antigravity 可以负责对话，Drive 用单独的 OAuth 授权，生图用 Gemini API Key。只想查公开 YouTube 标题时，配置好对话引擎即可。

## 1. 选择对话引擎

### Antigravity

在启动 GoogleHub 的同一个系统账号下安装并登录 `agy`。可在终端逐项检查：

```powershell
agy login --status
agy models
agy usage
```

- 未登录时运行 `agy login`，再检查状态。若应用找不到 CLI，检查「设置 → 桌面与数据」中的检测结果；安装后从托盘彻底退出并重新启动。
- 在输入框下方选 Antigravity 和可用模型。顶栏展示 CLI 报告的账号、模型组剩余比例和重置时间，点击查看明细。这些数值与 Gemini API 项目用量分开。

### Gemini API

1. 打开「设置 → Gemini API」，填写 [Google AI Studio](https://aistudio.google.com/apikey) 提供的 API Key。
2. 使用官方接口时将「服务地址」留空。若指定其他服务，密钥和对应请求将发送给该地址。
3. 点击「同步可用模型」，选择默认模型，再点「测试并保存」。
4. 需要用它对话时，在输入框下方切换到 Gemini API。其他引擎也可以调用依赖该密钥的工具。

同步模型只表明服务返回了模型列表，不代表每种生成请求都有可用额度。`/Flow` 使用官方 Gemini API 的视频工具，要求官方地址和密钥，并在生成前请求确认。生成的 MP4 在系统下载目录，文件名以 `GoogleHub-` 开头。

### Gemini CLI

在「设置 → 桌面与数据」检查安装情况。未检测到时可点「安装 Gemini CLI」，也可在安装 Node.js 和 npm 后运行：

```powershell
npm install -g @google/gemini-cli
gemini
```

在终端完成 CLI 自身的登录流程，再回到桌面端选择 Gemini CLI。

## 2. 连接云端服务

只需连接要使用的服务，无需一次配齐。以下步骤在 **Electron 桌面版** 完成。

1. 在 [Google Cloud 控制台](https://console.cloud.google.com/) 选择项目，启用目标 API，按服务要求配置 MCP 访问。配置 OAuth 同意界面；项目处于测试状态时，确认当前账号在允许测试的用户中。
2. 创建 **桌面应用** 类型的 OAuth 客户端，下载 JSON 到本机。应用读取其中的 `installed` 配置；Web 客户端、服务账号 JSON 和 API Key 都不是这个文件。
3. 在「权益中心」找到对应卡片，点击「连接」，选择 JSON。在系统浏览器选择账号并完成同意。保持应用打开，等待本机回调完成。
4. 连接后应用会自动发起一次只读检查。以后可点击「测试」重试。**已授权**表示存在本地授权记录，**已验证**才表示本次检查收到结果。

| 服务 | 请求的 OAuth scope 后缀 | 「测试」执行的操作 | 对话示例 |
| --- | --- | --- | --- |
| Google Drive | `drive.file` | `drive_space` 查询容量 | 列出你能看到的最近 5 个 Drive 文件和修改时间。 |
| Gemini Notebook | `notebook` | `list_notebooks` 列出笔记本 | 列出我的笔记本，等我选定后再读来源。 |
| Colab 运行时 | `colaboratory` | `list_runtime_specs` 查询可选规格 | 查一下订阅类型和可用 GPU，先不要创建运行时。 |

完整 scope 前缀为 `https://www.googleapis.com/auth/`。参考：[桌面应用 OAuth](https://developers.google.com/identity/protocols/oauth2/native-app) · [Drive 权限](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) · [Notebook MCP](https://developers.google.com/notebook/docs/mcp) · [Colab MCP](https://developers.google.com/colab/api/reference/mcp)

### 每项服务实际能做什么

- **Drive**：查容量、列出应用可见的最近 30 个非回收站文件、新建文本文件。列表为空不代表整个云盘为空。
- **Gemini Notebook**：列出、读取或新建笔记本；添加网页或文本来源；查询来源状态、读取内容并基于来源提问。`/NotebookLM` 是指令入口，不代表已接入网页产品的全部功能。
- **Colab**：查询订阅、规格、运行时和会话；创建运行时或会话，执行 Python。可以先请 AI 列出并复用已有运行时。创建资源或执行代码前检查确认框；结束后核对运行时状态，不要把关闭对话当作释放资源。
- **断开连接**：在对应卡片点「断开」，移除该服务的本地授权记录。若还需撤销账号端的访问权，请到 [Google 账号连接管理](https://myaccount.google.com/connections) 处理。

## 3. 验证工具有没有执行

开启「自动调度」，直接发送任务，或通过 `/`、`@` 和「在对话中使用」填写提示。**填入指令不是执行结果**。展开回复的「工具调用」，逐项核对状态、摘要和返回数据。

| 看到的现象 | 可以确认 | 尚未验证 |
| --- | --- | --- |
| Notebook 或 Colab「查服务」返回工具数 | 服务目录可访问 | 当前账号能访问数据或创建资源 |
| 连接后「测试」通过 | 表中对应的只读请求成功 | 写入、生成、GPU 分配等其他操作 |
| YouTube 返回标题和作者 | 公开元数据请求成功 | 视频内容分析；该操作另需 Gemini API |
| 作品库出现 `.ipynb` | 已生成笔记本文件 | 云端运行时已启动或代码已执行 |
| 工具返回新文件 ID、执行输出或本地 MP4 路径 | 对应请求返回了具体结果 | 结果是否满足任务要求，仍需打开核对 |

首次验证可用[首页的双工具示例](../README.md#试一次可核对的工具调用)。[新版工作台](https://github.com/shuozi-xintiao/GoogleHub/commit/6390c3aeb758e7594ae854d179635402cdf5ce99)的桌面实测覆盖了 Antigravity 额度和 YouTube 公开标题、作者查询；Notebook 与 Colab 的未授权目录检查不算账号读写验证。其他服务请使用自己的凭据按表逐项测试。

## 4. 自定义 MCP

在「设置 → MCP 服务」填写名称、Endpoint 和可选的 Authorization 请求头，点击「添加服务」。启用该服务并点击「检查连接」，核对发现的工具，再用 `/MCP` 描述目标。客户端支持 Streamable HTTP 的 JSON 或 SSE 响应，不直接启动 stdio 服务。

## 5. 权限、备份与排查

- **仅只读**：工作台拦截本地写入、命令、自定义 MCP 执行以及 Drive、Notebook、Colab 的写入或执行和视频生成。只读查询仍可向所选服务发请求。
- **标准模式**：适合正常编辑。新建云端文件、笔记本、运行时及执行云端代码等操作会请求确认。**完全权限**放宽本地引擎限制，不会替你获取 Google 授权。
- **数据**：OAuth 授权记录由 Electron `safeStorage` 加密后保存。Gemini API Key 和 MCP 请求头保存在应用本地设置中，与 OAuth 记录分开。工具结果会回传给当前对话模型，请留意资料内容及所选服务。
- **迁移**：「设置 → 桌面与数据 → 导出」默认勾选「导出时移除密钥」。备份仍可能包含对话、工作区路径和生成内容。导入会替换当前数据，先保留原备份；换机后重新检查各项授权。

| 问题 | 排查顺序 |
| --- | --- |
| 检测到账号，但 Drive 仍显示「需授权」 | 顶栏读取的是 Antigravity 身份；在 Drive 卡片单独连接 |
| 选择 JSON 后提示类型错误 | 确认选择的是桌面应用 OAuth 客户端，不是服务账号 |
| 浏览器同意后未完成连接 | 确认应用仍在运行，本机 `127.0.0.1` 回调可达，再重新连接 |
| 目录能查，账号测试失败 | 检查启用的 API、项目、同意范围和账号访问资格；按工具返回的具体错误处理 |
| 工具调用里没有目标服务 | 检查自动调度开关、服务状态和权限；在新对话中明确要求调用该工具并返回结果 |
| 视频生成提示需要官方密钥 | 检查 API Key 和服务地址，不能用 Flow 网页登录态代替 |
