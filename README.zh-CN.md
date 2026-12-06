# DSH Codex 桥接

[English](README.md)

从 DeepSeek Harness Desktop 的「Codex」面板使用 SSH 主机上的 Codex。模型会话由 SSH 主机运行，项目命令和文件改动由本机 DSH 处理。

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

输入 SSH 别名和本机项目目录的绝对路径，点「连接」。首次使用默认勾选「启用 Codex 原生工具」。可以让 Codex 检查一个项目文件、应用一处补丁，再运行项目测试。

- 原生 `exec_command` 在本机 DSH 沙箱中执行，每次最长 30 分钟。批准前可查看完整命令、工作目录和输入权限。「本机终端会话」显示近期输出及退出状态，并支持单独停止进程。Codex 请求可交互会话时，你和 Codex 都可以向该进程输入。面板以纯文本显示日志，支持按行输入。
- 原生 `apply_patch` 使用 DSH 的工作区文件系统。UTF-8 文本文件读写上限为 64 KiB，受保护路径和链接不可访问。面板展示写入前后的完整文本，新建目录和删除文件也需要逐项批准。涉及多个路径的补丁，如果后续操作被拒绝，已经批准并写入的改动会保留。
- 「停止本轮」会取消待处理审批和本轮启动的命令，并请 Codex 中断本轮。终端进程运行时可以继续发消息。只要 DSH 仍在运行，SSH 断开后也能按原主机和工作区查看进程。重连后可先核对进程结果，再决定是否重跑。若 DSH 在记录结果前重启，对话会标为「结果未知」。会话中的文本和工具结果会发送给 SSH 主机。

面板会保存最近连接的主机和工作区，方便一键重连。已连接时可以直接切换 Codex 模型和推理档位，查看计划、思考过程、Token 用量和账号额度窗口。「历史会话」显示本插件为当前 SSH 主机、本机工作区和执行模式记录的会话。升级时会保留已保存的当前会话。所选模型、推理档位和最近的连接都保存在本机 DSH profile 中。

断开后，用同一主机和工作区重连会按原模式恢复会话。切换执行模式或启用升级新增的工具时，先断开，再点「新会话」。取消勾选「启用 Codex 原生工具」可使用兼容模式。该模式通过原有动态工具查看 Git 状态、列目录、读取文本、运行 npm 或 Maven 预设，以及在本机批准后运行命令。兼容模式只需要 App Server 的 SSH 连接。

## 开发与验证

使用 Node.js 24 运行 `npm ci`、`npm run check` 和 `npm test`。运行 `npm run bundle -- windows` 或 `npm run bundle -- macos`，在 `dist/` 生成安装包。

可以用 DSH 0.2.1-rc.5 的 CLI 入口和对应平台的安装包运行冒烟测试。测试使用隔离的 DSH profile 和模拟 SSH 对端，覆盖原生模式与兼容模式，无需 Codex 账号或 VPS。

```sh
node scripts/smoke.mjs /path/to/dsh/lib/bin.js dist/dsh-codex-bridge-0.4.0-windows.tgz
```

CI 分别在 Windows 和 macOS 上运行检查、单元测试和安装包冒烟测试，并上传对应安装包。冒烟测试包含向命令写入标准输入、从下一轮验证正在运行的回环开发服务，以及重连后停止同一个 PTY。设置 `BRIDGE_SMOKE_LONG=1` 可额外运行 185 秒的长命令测试。

MIT 授权。
