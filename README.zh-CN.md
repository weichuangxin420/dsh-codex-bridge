# DSH Codex 桥接

[English](README.md)

从 DeepSeek Harness Desktop 的「Codex」面板使用 SSH 主机上的 Codex。模型会话由 SSH 主机运行，项目命令和文件改动由本机 DSH 处理。面板还支持图片附件、审批与沙箱策略、斜杠命令、自动重连，并显示 MCP 服务器状态。

## 使用前准备

- Windows 或 macOS 上的 DSH Desktop 0.2.1-rc.5。DSH 需要支持沙箱的本机 Shell，并能通过其 `PATH` 找到项目工具。
- DSH 能调用的 OpenSSH。在 Windows 的 `%USERPROFILE%\.ssh\config` 或 macOS 的 `~/.ssh/config` 配置 SSH 主机别名。
- 一台 Linux 或 macOS SSH 主机。非交互式 SSH 会话需要能执行 `codex`。原生模式使用 Codex CLI 0.173.0 的实验性 App Server 与 Exec Server 协议。Codex 在 SSH 主机登录即可，本机运行环境由 DSH 和 OpenSSH 提供。

## 配置 SSH 主机

在 SSH 主机运行 `npm install -g @openai/codex@0.173.0`，然后运行 `codex login` 或 `codex login --device-auth` 登录。首次连接先在本机终端核对服务器指纹。密钥有口令时，将密钥加入 SSH agent，再在本机验证别名是否可用。

```sh
ssh -T -o BatchMode=yes -o StrictHostKeyChecking=yes codex-vps codex --version
```

原生模式请使用单独的 SSH 别名。这个别名需要启用转发，且有效配置里不能带有 `LocalForward`、`RemoteForward` 或 `DynamicForward` 规则。SSH 服务端需要为登录账号允许远程转发（`AllowTcpForwarding remote` 或 `yes`），并保留客户端申请的回环绑定（`GatewayPorts no` 或 `clientspecified`）。插件为每次连接建立一条临时反向 SSH 隧道，WebSocket 仅在回环地址监听，并校验本次连接的令牌。无需开放公网端口。

插件会通过 SSH 启动 `env CODEX_EXEC_SERVER_URL=none codex app-server --listen stdio://`，并为原生会话注册 DSH 执行环境。SSH 主机的 Codex 配置需要避免用 `environments.toml` 覆盖执行环境。如果主机通过代理出网，请让非交互式会话启动的 Codex 能读取 HTTPS 代理配置。[上游 Exec Server 协议](https://github.com/openai/codex/blob/rust-v0.173.0/codex-rs/exec-server/README.md)

## 安装 Windows 或 macOS 版

从[发布页](https://github.com/weichuangxin420/dsh-codex-bridge/releases)下载对应平台的安装包，通过 `tar -xzf <压缩包>` 解压。在 DSH Desktop 的「插件」页添加解压出的 `package` 目录。安装包已包含 WebSocket 依赖。从侧栏打开「Codex」。macOS 包适用于 Apple 芯片和 Intel 芯片的 DSH。

使用独立 DSH CLI 时，执行 `dsh plugin --profile web add <package 的绝对路径>`，再运行 `dsh web`。从源码安装时，先在源码目录运行 `npm ci`，再添加该目录。

## 在 DSH 中使用

输入 SSH 别名和本机项目目录的绝对路径。点「测试连接」可先检查 SSH 主机、Codex 版本和登录状态，也可以直接点「连接」。首次使用默认勾选「启用 Codex 原生工具」。可以让 Codex 检查一个项目文件、应用一处补丁，再运行项目测试。

- 原生 `exec_command` 在本机 DSH 沙箱中执行。批准前可查看完整命令和工作目录。运行中实时显示输出，结束后显示输出和退出码。命令按非交互方式运行，请求时限为 180 秒。
- 原生 `apply_patch` 使用 DSH 的工作区文件系统。UTF-8 文本文件读写上限为 64 KiB，受保护路径和链接不可访问。面板展示写入前后的完整文本，新建目录和删除文件也需要逐项批准。涉及多个路径的补丁，如果后续操作被拒绝，已经批准并写入的改动会保留。
- 「停止本轮」会撤销待处理的审批、取消正在运行的本机命令，并请 Codex 中断本轮。会话中的文本和工具结果会发送给 SSH 主机。所选工作区和近期对话保存在本机 DSH profile 中。

面板会保存最近连接的主机和工作区，方便一键重连。打开面板时若主机尚未连接，会自动用最近一次使用的配置连接，有保存的会话时直接恢复；只有从未保存过连接、或自动连接失败时，才会停在连接卡片。已连接时可以直接切换 Codex 模型和推理档位，查看计划、思考过程、Token 用量和账号额度窗口。「历史会话」显示本插件为当前 SSH 主机、本机工作区和执行模式记录的会话，其中的「MCP 服务器」区块列出已连接 Codex 报告的 MCP 服务器。升级时会保留已保存的当前会话。所选模型、推理档位和最近的连接都保存在本机 DSH profile 中。

断开后，用同一主机和工作区重连会按原模式恢复会话。切换执行模式或启用升级新增的工具时，先断开，再点「新会话」。取消勾选「启用 Codex 原生工具」可使用兼容模式。该模式通过原有动态工具查看 Git 状态、列目录、读取文本、运行 npm 或 Maven 预设，以及在本机批准后运行命令。兼容模式只需要 App Server 的 SSH 连接。

## 面板能力

### 测试连接

连接卡片上的「测试连接」会检查 SSH 主机是否可达、Codex 是否已安装并登录，结果显示 Codex 版本和登录状态（如 `✓ codex 0.173.0 · 已登录`），失败时显示原因。已保存的连接也可以运行同样的检查。

### 发送图片

可以用三种方式给消息添加图片：从剪贴板粘贴（Windows 按 Ctrl+V，macOS 按 Cmd+V）、把图片文件拖进输入区，或点「添加图片」按钮选择文件。支持 PNG、JPEG、WebP 和 GIF 格式。每条消息最多 4 张图片，单张不超过 4 MB，总计不超过 10 MB；文件不是图片、图片过大或超过 4 张时，面板会给出说明。选中的图片以标签形式显示文件名和大小，发送前可逐张移除。只发图片、不写文字也可以。会话中的图片在本次会话内显示为缩略图，点击可在面板内放大，再次点击或按 Esc 关闭；重启后缩略图会变成带文件名的占位标签，因为图片数据不落盘。

### 审批与沙箱策略

工具栏上的「审批」和「沙箱」控件设置当前连接使用的 Codex 审批策略和沙箱策略：

- 审批：不可信、需要时请求、从不。
- 沙箱：只读、工作区写入、完全访问。

修改立即生效，并显示「策略已更新」提示；不支持的策略或无效取值会显示错误。「完全访问」会先弹出二次确认：它放宽的是 Codex 自身的沙箱策略，本机工具仍在本 profile 的 DSH shell 沙箱内执行。勾选「启用 Codex 原生工具」时，审批控件不可用并固定为「从不」，原生模式由 DSH 接管工具审批；沙箱只提供「工作区写入」。兼容模式支持全部审批策略和沙箱策略。已保存的连接会记录当前策略，并显示类似 `从不 · 工作区写入` 的摘要。

### 斜杠命令

在消息开头输入 `/` 时，输入框上方会弹出「命令」面板，并按输入内容过滤。用上下方向键选择，Enter 执行所选命令，Esc 关闭。可用命令取决于当前连接：

- `/compact`：压缩上下文，完成后以系统提示告知。
- `/status`：打开「会话状态」浮层，显示已登录账号、5 小时和本周额度、Token 与上下文占用、会话 ID 和模型、当前策略，以及连接的主机别名和工作区。按 Esc 或点击浮层外部关闭。
- `/help`：以系统提示列出可用命令。
- `/new`：开始新会话。

只有匹配到的命令会被拦截，其余文本（包括未匹配的 `/` 输入）仍作为普通消息发给 Codex。命令结果、上下文压缩完成和 Fork 成功等系统提示以会话中的灰色条目显示。

### 断线重连

连接中断后，面板会自动重试。顶部显示黄色「连接中断，正在重连…」横幅，说明当前是第几次尝试、最多尝试几次，以及下次重试前的等待秒数；「立即重试」马上用相同的主机和工作区重连，「停止重连」则断开连接。所有尝试都失败后，横幅变为红色并显示「重连失败」，同时提供重试按钮。重连会恢复同一主机和工作区已保存的会话。

### 历史会话操作

打开「历史会话」，把鼠标移到某条会话上，通过「更多操作」（⋯）菜单可以内联重命名、Fork、归档或取消归档，以及二次确认后删除。Fork 后的会话会成为当前会话，已归档的会话带有「已归档」标记，删除操作无法撤销；当前打开的会话不能删除，需要先切换到其他会话。每次操作后列表都会刷新，当前会话保持高亮。

### MCP 服务器

「历史会话」抽屉中的「MCP 服务器」区块列出 Codex 报告的 MCP 服务器。每条显示状态点（「就绪」「错误」或「未连接」）、服务器名称、工具数量，以及 Codex 提供时的认证状态。点「刷新 MCP 服务器」可重新查询；区块会按情况显示加载中、空列表或加载失败状态。

## 开发与验证

使用 Node.js 24 运行 `npm ci`、`npm run check` 和 `npm test`。运行 `npm run bundle -- windows` 或 `npm run bundle -- macos`，在 `dist/` 生成安装包。

可以用 DSH 0.2.1-rc.5 的 CLI 入口和对应平台的安装包运行冒烟测试。测试使用隔离的 DSH profile 和模拟 SSH 对端，覆盖原生模式与兼容模式，无需 Codex 账号或 VPS。

```sh
node scripts/smoke.mjs /path/to/dsh/lib/bin.js dist/dsh-codex-bridge-0.5.0-windows.tgz
```

CI 分别在 Windows 和 macOS 上运行检查、单元测试和安装包冒烟测试，并上传对应安装包。

MIT 授权。
