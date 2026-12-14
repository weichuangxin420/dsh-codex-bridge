# VPS Codex CLI

在一个 macOS 终端里切换 Codex、DeepSeek Harness 和 Antigravity。可以在本机工作，也可以通过 SSH 让引擎在 VPS 的项目目录里运行。远程 Codex 还可以通过 `--mac` 请求读写本机项目文件。

这是一套独立的 Node.js 命令行实现。它通过公开的 stdio 协议与已安装的引擎通信，无需 DSH Desktop、桌面插件或常驻服务。没有第三方运行时包依赖。

## 安装

Mac 需要 Node.js 22.19 或更高版本、npm 和系统 OpenSSH。Apple 芯片和 Intel Mac 使用同一个 npm 包。安装时任选一种方式。

```sh
# 从下载的独立安装包安装
npm install -g ./vps-codex-0.2.0.tgz
vps-codex --help

# 或者在本仓库根目录从源码安装
npm install -g ./cli
```

在运行引擎的机器安装所需 CLI，并用它自己的方式登录。只使用 VPS 时，Mac 可以不安装对应的引擎。运行引擎的 Node.js 版本还需要满足该引擎自己的要求。

| 选择 | 运行端命令 | 接入协议 | 准备 |
| --- | --- | --- | --- |
| `codex`（默认） | `codex app-server --listen stdio://` | [Codex App Server](https://developers.openai.com/codex/app-server/) | 安装 `@openai/codex`，用 `codex login` 登录。Mac 文件桥接使用实验性动态工具，已对照 0.173.0 和 0.177.4 |
| `dsh` | `dsh acp` | [DeepSeek Harness ACP](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/acp/acp/README.md) | 可用 `npm install -g @deepseek-ai/dsh@0.2.1-rc.5`，在 DSH 中配置模型凭据，或由运行环境提供 `DEEPSEEK_API_KEY` |
| `antigravity` 或 `agy` | `agy acp` | [Google Antigravity ACP](https://antigravity.google/docs/ide/extensions/acp/) | 按 [Google 安装说明](https://antigravity.google/docs/install/) 安装支持 ACP 的 CLI，在运行端用 `agy` 或 `agy acp --login` 完成认证 |

如果 Mac 使用自己构建的 DSH，可以将 `VPS_CODEX_DSH_JS` 设为编译后的 `apps/cli/lib/bin.js` 绝对路径。它只影响本机 DSH，使用启动本 CLI 的 Node 运行。VPS 始终使用非交互 SSH 环境中的 `dsh`。

## 从本机开始

```sh
cd ~/src/my-project
vps-codex doctor dsh
vps-codex dsh
```

直接输入问题即可开始。提示符会显示引擎、主机和工作目录。切换命令只改变下一次对话的目标，发送第一条消息才启动进程。

```text
/use codex
/use agy
/ssh dev-vps /srv/my-project
/use dsh
/local
/mac dev-vps .
/review
/status
/exit
```

- `/use` 保留当前工作目录，使用所选引擎的默认模型。`/local [目录]` 返回本机，省略目录时使用启动位置。`/ssh 别名 /远端绝对路径` 转到 VPS。命令中的路径可含空格，在对话内无需给路径加引号。
- `/model ID` 选择模型，`/model` 回到默认值。DSH 按 ACP 返回的完整值或唯一名称匹配。上游未提供可切换模型时会报错。
- 会话按引擎、主机、目录、Mac 桥接目录和模型分别保存于当前进程。切回相同目标可继续原会话。不同引擎不会互传聊天记录。切换模型也会切换会话。
- `/status` 查看目标、会话 ID、模型、上下文和额度；交互提示符也会用紧凑形式显示模型、上下文占用和剩余额度。`/new` 在当前目标重新开始。`/resume ID` 或启动参数 `-r ID` 重新打开该引擎在相同机器和目录保存的会话，不重放历史消息。恢复能力由引擎提供。
- `/review` 审查未提交改动；`/review <分支>` 或 `/review branch <分支>` 对比基线分支；`/review commit <SHA>` 审查指定提交。后续章节说明引擎差异。
- `Ctrl+C` 请求中断当前轮次并断开相应进程，下一轮尝试恢复。已经完成的文件操作不会撤销。空闲时 `Ctrl+C` 或 `/exit` 退出。以 `//` 开头可以发送以 `/` 开头的消息。

## 状态与用量

交互模式在每条提示符后追加当前会话的状态摘要，自动隐藏尚无数据的字段：

- 模型来自会话本身（DSH 的 ACP 模型选项、Codex 的线程响应或后续设置通知）。
- 上下文来自 Codex 的 `thread/tokenUsage/updated` 或 DSH ACP 的 `usage_update`，显示最近一次请求占用与上下文窗口的比例。
- 额度显示 Codex 账号的剩余百分比和重置时间（5 小时、7 天等窗口），并在 Codex 发出额度更新通知时自动刷新。Credits 余额单独显示。
- 账号显示 Codex 的套餐、邮箱和工作空间（服务提供时）。

`/status` 会展开完整数值与重置时间。DSH 通过 ACP 目前只提供上下文用量，不提供账号或额度数据，因此不会显示这两项；Codex 的旧版本若不支持账号查询接口，也会安静地跳过对应字段。

## 工具与输出

交互模式在工具开始时显示摘要：Codex 的 `commandExecution` 显示 `$ 命令`，`fileChange` 显示项目路径摘要，MCP 和联网搜索显示服务、工具或查询；DSH ACP 的 tool call 显示工具名以及其中的命令或路径。工具完成后显示结果，单次最多 4,000 字符，终端最多显示前 30 行。审批仍展示完整命令、路径和参数。

## 代码审查

交互模式输入 `/review` 审查当前工作区未提交的改动；`/review <分支>` 或 `/review branch <分支>` 对比基线分支；`/review commit <SHA>` 审查指定提交。报告流到当前终端，不会自动修改文件。

- Codex 在当前会话线程调用原生 `review/start`，使用 `uncommittedChanges`、`baseBranch` 或 `commit` 目标，并显示返回的 Markdown 报告或结构化发现（文件、行号、优先级）。
- `--mac` 模式由本机 Git 收集所选范围的 diff，再以 `custom` 审查指令发给远端 Codex，内容最多 120,000 字符，避免远端检查一个它看不到的工作区。
- DSH 与 Antigravity 的 ACP 没有原生审查方法，CLI 会发送一条只读代码审查提示，由运行端 agent 使用自己的文件与 shell 工具检查并流式回答；仍遵循该引擎的权限和审批。
- 本机 Git 需可用；`--mac` 的 `/review` 会在本机只读执行 `git status`、`git diff` 或 `git show`。

## 连接 VPS

在 Mac 的 `~/.ssh/config` 配置专用别名，按实际情况替换示例值。首次连接请先核对服务器主机密钥，并确保该 Mac 的公钥已获授权。

```sshconfig
Host dev-vps
    HostName server.example.com
    Port 22
    User developer
    IdentityFile ~/.ssh/id_ed25519
    IdentitiesOnly yes
```

```sh
ssh dev-vps
# 核对后退出远程 shell，再从 Mac 运行
ssh -T -o BatchMode=yes -o StrictHostKeyChecking=yes dev-vps dsh --version
vps-codex doctor dsh -H dev-vps -C /srv/my-project
vps-codex dsh -H dev-vps -C /srv/my-project
vps-codex agy -H dev-vps -C /srv/my-project
vps-codex codex -H dev-vps -C /srv/my-project
```

`doctor` 只启动进程和握手，不调用模型。省略引擎名会检查三项，任何一项不可用就返回非零。握手通过后仍需确保引擎已在运行端登录。VPS 需要支持 POSIX shell，非交互启动脚本不能向标准输出打印欢迎信息。只接受 SSH 主机别名或简单主机名，用户名和端口请写入 SSH 配置。使用严格主机密钥检查、批处理模式，关闭端口转发、SSH agent 和 X11 转发。消息和会话 ID 经标准输入传输。

本机与普通 VPS 模式中，文件和命令由对应机器上的引擎依其自身策略处理。普通 VPS 会话不自动同步 Mac 目录或复制 Mac 凭据。优先使用权限受限的项目账户。交互模式会显示上游发来的操作审批，输入完整的 `yes` 才同意。引擎已获准的操作可能直接执行。

## 用 VPS 的 Codex 处理 Mac 项目

```sh
cd ~/src/my-project
vps-codex codex -H dev-vps --mac .
```

试着输入「用 mac_list 看根目录，再用 mac_read 概括 README.md」或「用 mac_exec 运行项目测试」。每次列目录、读取、修改或执行命令都会单独询问，编辑时显示路径和变更，执行命令时显示完整命令、工作目录和超时。批准读取的内容、工具结果和消息会发送至远端。文件留在 Mac 上，无需把整个仓库上传或开放监听端口。

- `mac_list` 最多显示 200 项。`mac_read` 读取 UTF-8 文本。`mac_edit` 用精确且唯一的片段替换，或在已有目录中创建文件。每个文件最多 128 KiB。
- `mac_exec` 在项目内的工作目录运行非交互命令，使用本机 shell（macOS/Linux 为 bash，Windows 为 PowerShell）。默认超时 180 秒，最多 600 秒；stdout 与 stderr 各保留最多 12 KiB，超出时标记截断。命令以当前用户身份执行，可能访问项目目录之外的文件和网络，审批是唯一的边界。
- 工作区只接受项目相对路径，拒绝隐藏路径、常见凭据文件名、链接和越界访问。写入前重新检查原文。文件名规则无法识别正文中的敏感信息，请只选可信项目并核对每次操作。
- 此模式给远端 Codex 请求只读沙箱，关闭 SSH 主机上的 shell 工具；本机命令只能通过 `mac_exec` 由用户逐次批准后执行。它只支持交互式 Codex，不能同时使用 `-C` 或 `-p`。切换到其他引擎前先用 `/local` 或 `/ssh` 选定工作目录。

## 脚本与验证

```sh
vps-codex agy -p '简要说明此项目'
printf '%s\n' '只回复 OK' | vps-codex dsh -p - --json
vps-codex codex -H dev-vps -C /srv/my-project -p '概括目录结构'
vps-codex dsh --resume "$SESSION_ID" -p '继续上个问题'
```

`-p` 输出回答后退出，发给客户端的审批请求一律拒绝。此选项不改变上游已批准的权限。`--json` 逐行输出 `session`、`delta`、可选 `tool`、`toolOutput`、`done` 事件。首行含 `id`。错误进入 stderr，失败返回非零。敏感输入请用管道，避免写进 shell 历史或本地参数。

```sh
# 从本仓库根目录执行，无需模型账户或 VPS
npm --prefix cli test
npm pack ./cli
```

单元测试覆盖会话路由、审批、取消和文件约束。六种路由的进程测试使用模拟协议端。macOS CI 另行打包、全局安装并检查命令入口。测试不会替你登录。卸载命令为 `npm uninstall -g vps-codex`。
