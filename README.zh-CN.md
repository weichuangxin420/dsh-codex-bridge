# DSH Codex 桥接

[English](README.md)

在 DeepSeek Harness Desktop 的「Codex」面板里与 SSH 主机上的 Codex 对话。Codex 管理会话和模型调用，DSH 在本机执行已注册的工作区工具，再回传结果。

## 使用前准备

- Windows 或 macOS 上的 DSH Desktop 0.2.1-rc.5，以及 DSH 能调用的 OpenSSH 客户端。
- 一台可用 SSH 登录的 Linux 或 macOS 主机。主机上的 Codex CLI 已登录，且非交互式 SSH 会话能执行 `codex`。桥接使用 App Server 的实验性动态工具接口。
- 支持沙箱的 DSH 本地 Shell。运行 Git 和测试时，相应的 Git、npm 或 Maven 应能从这个 Shell 找到。

在 SSH 主机上用 `npm install -g @openai/codex` 安装 Codex，通过 `codex login` 或 `codex login --device-auth` 登录。在本机 OpenSSH 配置里设置主机别名，例如 `codex-vps`。首次连接时在终端核对主机指纹，密钥有口令时先将其加入 SSH agent，再运行 `ssh -T -o BatchMode=yes -o StrictHostKeyChecking=yes codex-vps codex --version` 验证。

插件通过 SSH 启动 `env CODEX_EXEC_SERVER_URL=none codex app-server --listen stdio://`。云端 Codex 配置中应避免用 `environments.toml` 覆盖这个执行环境设置。Codex 登录凭据由 SSH 主机上的账户保存。如果 SSH 主机通过代理出网，请确保非交互式 SSH 启动的 Codex 能读到 HTTPS 代理配置。

## Windows 安装

PowerShell 中运行 `ssh -V` 检查 OpenSSH，配置文件位于 `%USERPROFILE%\.ssh\config`。用 `tar -xzf <压缩包>` 解开 Windows `.tgz`。在 DSH Desktop 的「插件」页添加解压得到的 `package` 目录，然后从侧栏打开「Codex」。

## macOS 安装

使用系统自带的 OpenSSH，在 `~/.ssh/config` 配置主机。用 `tar -xzf <压缩包>` 解开 macOS `.tgz`，在 DSH Desktop 的「插件」页添加其中的 `package` 目录。Apple 芯片和 Intel 芯片共用这一份 JavaScript 插件包。

源码目录也可以直接安装。有独立 DSH CLI 时，可以执行 `dsh plugin --profile web add <绝对路径>`，再运行 `dsh web`。

## 在 DSH 中使用

填写 SSH 主机别名和本机项目目录的绝对路径，点击「连接」。可以先让 Codex 检查 Git 状态。运行测试时，面板会展示实际命令和工作目录，批准后才执行。「停止本轮」会取消本地操作并向 Codex 请求中断。断开后用同一主机和项目重连会恢复原会话，也可以从连接页新建会话。

| 工具 | 执行动作 |
| --- | --- |
| `local_git_status` | 查看所选工作区的 Git 状态。 |
| `local_list_files` | 列出一个工作区目录，返回有限数量的条目。 |
| `local_read_file` | 读取工作区内的 UTF-8 文本，限制返回大小。 |
| `local_run_tests` | 本机确认后运行 `npm-test` 或 `maven-test` 预设。用项目自身准备的测试依赖。 |

文件工具检查路径及其实际指向，排除常见凭据路径。Git 和测试通过 DSH 沙箱执行。云端 Codex 会收到你的消息、可用工具的定义，以及实际返回的工具结果。工具结果可能含有文件内容和命令输出。插件将工作区、会话 ID、近期对话和调用结果存在 DSH profile 的插件数据目录中。相同调用返回已保存结果，记录已开始但结果未知的调用需要先核对上次执行。

## 开发和打包

使用 Node.js 24，运行 `npm run check` 和 `npm test`。用 `npm run bundle -- windows` 或 `npm run bundle -- macos` 在 `dist/` 生成对应安装包。两个安装包使用同一份源码，CI 分别在 Windows 和 macOS 上检查并打包。

MIT 授权。
