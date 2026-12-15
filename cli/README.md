# VPS Codex CLI

在一个终端里切换 Codex、DeepSeek Harness 和 Antigravity。引擎可以运行在本机或 VPS；连接 VPS 时默认使用**本地客户端工作区**，云端引擎通过本地工具桥接读写本机文件、执行本机命令并审查本地改动。`-C` 可用于显式选择 VPS 上的远程工作区。**所有审批请求默认自动批准，不再逐次确认，也没有手动审批开关。**

这是一套独立的 Node.js 命令行实现。它通过公开的 stdio 协议与已安装的引擎通信，无需 DSH Desktop、桌面插件或常驻服务。没有第三方运行时包依赖。

## 安装

客户端需要 Node.js 22.19 或更高版本和 npm；连接 VPS 还需要系统 OpenSSH。macOS 和 Windows 使用同一个 npm 包。安装时任选一种方式。

```sh
# 从下载的独立安装包安装
npm install -g ./vps-codex-0.10.0.tgz
vps-codex --help

# 或者在本仓库根目录从源码安装
npm install -g ./cli
```

在运行引擎的机器安装所需 CLI，并用它自己的方式登录。只使用 VPS 时，客户端可以不安装对应的引擎。运行引擎的 Node.js 版本还需要满足该引擎自己的要求。

| 选择 | 运行端命令 | 接入协议 | 准备 |
| --- | --- | --- | --- |
| `codex`（默认） | `codex app-server --listen stdio://` | [Codex App Server](https://developers.openai.com/codex/app-server/) | 安装 `@openai/codex`，用 `codex login` 登录。本地工作区桥接使用实验性动态工具，已对照 0.173.0 和 0.177.4 |
| `dsh` | `dsh acp` | [DeepSeek Harness ACP](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/acp/acp/README.md) | 可用 `npm install -g @deepseek-ai/dsh@0.2.1-rc.5`，在 DSH 中配置模型凭据，或由运行环境提供 `DEEPSEEK_API_KEY`。本地工作区通过本地 MCP 服务和临时 SSH 反向隧道提供 |
| `antigravity` 或 `agy` | `agy acp` | [Google Antigravity ACP](https://antigravity.google/docs/ide/extensions/acp/) | 按 [Google 安装说明](https://antigravity.google/docs/install/) 安装支持 ACP 的 CLI，在运行端用 `agy` 或 `agy acp --login` 完成认证 |

如果本机使用自己构建的 DSH，可以将 `VPS_CODEX_DSH_JS` 设为编译后的 `apps/cli/lib/bin.js` 绝对路径。它只影响本机 DSH，使用启动本 CLI 的 Node 运行。VPS 始终使用非交互 SSH 环境中的 `dsh`。

## 从本机开始

```sh
cd ~/src/my-project
vps-codex doctor dsh
vps-codex dsh
```

直接输入问题即可开始。提示符会显示引擎、主机和工作目录。所有审批请求默认自动批准，不再询问 `yes`；交互模式会在自动批准时打印操作预览。切换命令只改变下一次对话的目标，发送第一条消息才启动进程；交互模式启动时会自动选中当前项目最近一次已保存的会话，输入 `/new` 可新建会话。交互界面使用 ANSI 配色、对齐的状态块和工具/审批分隔线；设置 `NO_COLOR=1` 或 `TERM=dumb` 可关闭颜色，`FORCE_COLOR=1` 可强制开启。

```text
/use codex
/use agy
/ssh dev-vps /srv/my-project
/use dsh
/local
/client dev-vps .
/sessions
/context
/jobs
/logs
/stop TASK_ID
/queue
/review
/diff
/undo
/status
/exit
```

- `/use` 保留当前工作区和目标，使用所选引擎的默认模型。`/local [目录]` 在本机运行引擎，省略目录时使用启动位置。`/ssh 别名 /远端绝对路径` 让引擎使用 VPS 上的远程工作区；`/client 别名 本地目录`（旧名 `/mac`）让云端引擎使用本地工作区。命令中的路径可含空格，在对话内无需给路径加引号。
- `/model ID` 选择模型：会话尚未启动时影响下一次启动；会话已启动时在现有线程内切换，不新开会话。DSH 按 ACP 返回的完整值或唯一名称匹配，Codex 在下一轮 `turn/start` 携带新模型。会话中不带 ID 的 `/model` 不会改变当前会话，需要先 `/new` 再恢复默认模型。`/resume ID` 后紧接 `/model ID` 会保留恢复目标。
- 会话按引擎、主机、工作区（本地或远程）和本地工作区路径保存于当前进程；同一引擎切换模型继续使用同一线程。不同引擎不会互传聊天记录。切回相同目标可继续原进程中的会话。
- `/sessions [数量] [--all]` 用临时只读连接列出可恢复会话，不创建新会话。默认只显示当前项目：Codex 本地工作区依赖本地会话绑定过滤账号级线程，DSH 和远程/本机引擎按引擎目录范围列出。`--all` 显示其他项目和来源待确认的线程，并标注归属；随后用 `/resume ID` 恢复。
- `/context` 查看当前会话启动时注入的本地项目上下文；需要先发送过一条消息或恢复会话。它只读展示，不会重新采集。
- `/jobs` 列出当前本地工作区后台任务的短 ID、状态、命令摘要、耗时和退出码；只在云端引擎 + 本地工作区模式下由 CLI 管理，远程/本机引擎不提供本地任务列表。
- `/logs [ID] [--tail N]` 查看指定任务或最近任务的日志尾部，默认显示最后 80 行；ID 支持短前缀。后台日志最多保留 64 KiB，截断时同时保留开头和结尾。
- `/stop ID` 停止指定本地后台任务（ID 支持短前缀）；退出或连接断开时会列出被终止的任务短 ID。
- `/queue` 查看、取回编辑、撤销、清空或发送当前项目的排队消息；运行中也可以执行。`/queue send` 只在空闲时开始发送，正常结束的回合会自动发送队列。
- `/status` 查看目标、会话 ID、模型、上下文和额度；交互提示符也会用紧凑形式显示模型、上下文占用和剩余额度。`/new` 在当前目标重新开始。`/resume ID` 或启动参数 `-r ID` 重新打开该引擎在相同机器和目录保存的会话；被本地索引绑定到其他项目的线程会被拒绝，没有绑定信息的旧线程会提示“来源待确认”。`/status` 只说明历史由云端引擎维护；CLI 不保存、不重放聊天记录。
- `/review` 审查未提交改动；`/review <分支>` 或 `/review branch <分支>` 对比基线分支；`/review commit <SHA>` 审查指定提交。后续章节说明引擎差异。
- `/diff` 查看当前会话最近一轮本地工作区回合的本轮差异；`/undo` 撤销该轮文件改动并保留回合开始前的未提交改动。两者只在交互模式、本地工作区且本机 Git 可用时记录，保留在当前进程内；下一条普通回合开始后会替换上一轮记录。
- `Esc` 中断当前回合；`Ctrl+C` 同样中断，空闲时退出；`/exit` 退出并中断当前回合。已经完成的文件操作不会撤销。以 `//` 开头可以发送以 `/` 开头的消息。

## 输入与运行中控制

交互模式使用原始键盘输入编辑器，输入编辑与回合执行相互独立：

- `Enter` 提交；`Shift+Enter`（终端需发送 modified-Enter 序列，例如 CSI-u）、`Ctrl+J`、`Alt+Enter` 插入换行。支持 bracketed paste 的终端会把粘贴的多行文本作为一条消息保留原始换行；`↑/↓` 浏览当前项目的历史输入；`Tab` 补全 `/` 命令和本地项目中的可见文件（沿用隐藏/敏感路径过滤，远程工作区不做本地文件补全）。
- 基础编辑：`←/→`、`Home/End`、`Backspace`、`Delete`、`Ctrl+A/E/U/K/W`；`Ctrl+D` 在空输入时退出。
- 运行中可以继续输入。Codex 会先尝试 `turn/steer`，成功后显示“引导已加入当前回合”；明确不支持、被拒绝或回合已经结束时转为排队。回执不确定时不排队、不重发，消息保留在输入历史中，可按 `↑` 取回。DSH 和 Antigravity 没有回合内引导，直接排队。
- 当前回合正常结束后自动发送当前项目的队列；中断或出错后队列保留。`/queue` 列出，`/queue edit N` 取回输入，`/queue drop N` 撤销，`/queue clear` 清空，`/queue send` 在空闲时发送。提示符和 `/status` 会显示“运行中”和“已排队”数量。
- 运行中 `/status`、`/jobs`、`/logs`、`/stop`、`/help`、`/context`、`/queue` 可立即执行；切换目标、会话、模型、列出会话或启动审查需要先按 `Esc` 中断或等待当前回合结束。`/exit` 会中断当前回合并退出。
- 草稿和输入历史按目标项目/引擎留在当前进程：切换目标时原项目草稿保留，新目标不会收到旧输入；取消或断线后草稿仍在。有草稿时，在草稿后换行输入已知 `/命令` 再回车，可以在保留草稿的情况下执行命令。
- `/jobs` 展示摘要，`/logs` 读取日志尾部，`/stop` 停止任务；命令执行完成后展示退出码与输出摘要，非零退出码在终端和 JSONL 中都会标明。

## 状态与用量

交互模式在每条提示符后追加当前会话的状态摘要，自动隐藏尚无数据的字段：

- 模型来自会话本身（DSH 的 ACP 模型选项、Codex 的线程响应或后续设置通知）。
- 上下文来自 Codex 的 `thread/tokenUsage/updated` 或 DSH ACP 的 `usage_update`，显示最近一次请求占用与上下文窗口的比例。
- 额度显示 Codex 账号的剩余百分比和重置时间（5 小时、7 天等窗口），并在 Codex 发出额度更新通知时自动刷新。Credits 余额单独显示。
- 账号显示 Codex 的套餐、邮箱和工作空间（服务提供时）。

`/status` 会展开完整数值与重置时间。DSH 通过 ACP 目前只提供上下文用量，不提供账号或额度数据，因此不会显示这两项；Codex 的旧版本若不支持账号查询接口，也会安静地跳过对应字段。

## 工具与输出

交互模式在工具开始时显示摘要：Codex 的 `commandExecution` 显示 `$ 命令`，`fileChange` 显示项目路径摘要，MCP 和联网搜索显示服务、工具或查询；DSH ACP 的 tool call 显示工具名以及其中的命令或路径。Codex 动态工具会解析 `contentItems`：读取文件显示路径、行数和字符数而不把整份源码刷到终端，命令显示退出码与关键输出；非零退出码（例如 `exit 7`）即使在无输出时也会在终端和 JSONL 中标为失败或异常状态。工具完成后显示结果，单次最多 4,000 字符并保留开头和结尾；终端对长结果显示前 15 行和后 14 行。所有审批请求默认自动批准；交互模式会打印 `自动批准` 及命令、路径、变更预览或上游请求详情，预览最多 4,000 字符，不再等待输入。推理内容以 `✻ 思考` 开头流式写入 stderr：Codex 通过 `model_reasoning_summary=auto` 的 summary 增量，DSH 通过 ACP 的 `agent_thought_chunk`；这些内容不会混入回答正文。

## 回合变更、Diff 与撤销

交互模式下，在本地工作区用 `codex`、`dsh` 或 `agy` 发送普通消息并完成后，CLI 会在回答后显示本轮变更摘要（仅本机 Git 仓库）：

- 回合开始前记录 Git 基线；回合结束后按工作树实际内容比较，只统计本轮新增、修改或删除的文件，给出文件状态、增删行数、总耗时，以及“此前已有改动”标记和回合前未提交文件数，避免把用户原有改动算进本轮。
- 自动汇总本轮通过 `mac_exec` 执行的命令：测试命令显示通过/失败及解析到的数量（Node test、Jest/Vitest、Cargo 等常见格式），构建命令显示结果，失败命令显示退出码和关键报错行。`npm test`、`node --test`、`pytest`、`cargo test`、`go test` 等会被识别为测试，构建命令同样被识别。
- 摘要底部给出 `/diff` 和 `/undo` 入口；被中断或失败的回合不显示摘要。队列中的每个普通回合各自计算和显示摘要。
- `/diff` 显示本轮相对回合前基线的统一 diff（最多约 60,000 字符，终端最多显示 400 行），不包含回合前已有的改动。二进制文件显示差异提示但不展开行统计。
- `/undo` 只恢复本轮改过的文件：修改和删除的文件写回回合前内容，新增文件删除；回合开始前已有的未提交改动保持不变。撤销不修改 Git 索引或提交历史。若文件在本轮结束后又被修改，`/undo` 会拒绝；超过 2 MiB、链接、隐藏/敏感路径或其他不可读取的文件不参与摘要和撤销，含此类文件时 `/undo` 会拒绝并提示手工处理。

限制：变更摘要在内存中保留，只覆盖当前会话最近一轮，进程重启、切换会话或开始下一轮后上一轮不再可撤销；远程工作区、本机引擎模式和没有本机 Git 的工作区不显示摘要；被 Git 忽略、隐藏或敏感的文件不纳入统计；回合进行中由外部进程造成的改动也会被计入本轮；回合摘要只在交互模式显示，`-p`/`--json` 不输出摘要事件。

## 项目上下文

云端引擎使用本地工作区时，CLI 会在创建或恢复会话时采集本地项目上下文，随首轮请求提供给引擎：

- 本机操作系统、架构、`mac_exec` 使用的 shell、本地工作区根目录和本地工具清单；如果引擎运行在 VPS 上，会明确区分模型运行端与本地执行环境。
- 本地 `AGENTS.md`：工作区及上层目录的规则，以及工作区内可见子目录的目录级规则（跳过隐藏目录、`node_modules`、`dist`、`build` 等），标注来源和适用范围；越具体的目录规则优先级越高。
- 本机 Git 分支、待变更摘要（最多列出 24 个条目）、Git 根目录。Git 不可用时只标注不可用，不阻塞会话。
- 检测到的技术栈、包管理器以及 `package.json` 的 `test`、`build`、`lint`、`typecheck` 等脚本入口。
- 上下文分别通过 Codex 的 `developerInstructions` 或 DSH/Antigravity 的本地 MCP 初始说明发送；会话内可用 `/context` 查看。
- 上下文总量约 22,000 字节，单个 `AGENTS.md` 最多读取 16 KiB，目录扫描限制深度和数量；超出时标注截断或省略。除这些规则外，不会自动上传其他项目文件内容。
- 本地引擎模式和 `-C` 远程工作区模式不注入此上下文，由引擎直接读取其工作区规则。

## 会话连续性与项目绑定

- 按当前产品约定，**会话历史、上一轮需求、修改记录和剩余步骤都由云端引擎线程维护**。CLI 本地只保留项目-会话绑定，不保存提示词、标题、模型、聊天记录、diff 或文件正文。
- 本地会话索引写入 `~/.vps-codex/sessions.json`（设置 `VPS_CODEX_HOME` 可改变根目录），POSIX 上权限为 0600。只记录引擎、SSH 主机、工作区模式、规范化项目根、会话 ID 和创建/活动时间，最多保留 400 条。旧版索引中的标题、模型和上一轮需求在读取时会被丢弃。
- 交互启动时自动选中当前项目最近写入的绑定会话，发送第一条消息后恢复；`/new` 新建会话。`/sessions` 默认只显示当前项目，标题和模型来自引擎返回；`/sessions --all` 显示其他项目和来源待确认的线程。`/status` 只说明会话历史由云端引擎维护。
- 已绑定到其他项目的线程会在 `/resume` 和 `-r` 连接前被拒绝，并提示原项目路径。没有绑定信息的旧线程标记为“来源待确认”；显式 `/resume ID` 恢复时给出提示，成功后绑定到当前项目。
- Codex 本地工作区没有引擎侧目录过滤，默认只展示有本地绑定的线程；DSH、远程工作区和本机引擎按引擎目录范围列出，再与本地索引合并。`/sessions` 在引擎临时不可用时降级显示本地记录。
- 同引擎切换模型优先保留线程：Codex 在下一轮 `turn/start` 携带新模型，DSH 通过 ACP 模型配置切换。当前会话中不带 ID 的 `/model` 不会隐式新开会话；`/resume ID` 后紧接 `/model` 保留恢复目标。
- 自动恢复仅用于交互模式；脚本请用 `-r ID` 显式恢复。恢复失败时可用 `/new` 新开会话。
- 只有发送消息或启动审查才会写入/更新项目绑定；打开后没有交互的空会话不会记录，也不会自动恢复，避免恢复上游尚未落盘的 Codex 空线程。
- 恢复后的上一轮需求、已改文件、剩余步骤和历史回放由云端引擎会话上下文维护；本地不缓存也不展示这些内容。早期未写入绑定的会话（尤其是 Codex 本地工作区线程）需要 `/sessions --all` 查看并显式恢复。

## 代码审查

交互模式输入 `/review` 审查当前工作区未提交的改动；`/review <分支>` 或 `/review branch <分支>` 对比基线分支；`/review commit <SHA>` 审查指定提交。报告流到当前终端，不会自动修改文件。

- Codex 在当前会话线程调用原生 `review/start`，使用 `uncommittedChanges`、`baseBranch` 或 `commit` 目标，并显示返回的 Markdown 报告或结构化发现（文件、行号、优先级）。
- 本地工作区模式由本机 Git 收集所选范围的 diff，再以 `custom` 审查指令发给远端 Codex；未提交审查还会逐文件读取未跟踪文件文本并附在材料中。审查前显示纳入/跳过/截断的文件数与 Git diff 字符数。
- 未跟踪文件沿用项目可见路径规则：隐藏或敏感路径、二进制、链接和超过 64 KiB 的文件不会上传正文，而是列入“未包含”清单并标明原因；总材料上限 120,000 字符，超限时截断并计数。没有可审查正文时直接提示“没有可审查内容”，不调用模型。
- 自动批准模式下，本地工作区的审查仍是只读的：Codex 动态本地工具和 DSH/Antigravity 的本地 MCP 工具只允许 `mac_list`、`mac_read`、`mac_job_status`，编辑和执行工具会被拒绝。远程/本机引擎模式的只读性仍由引擎自身策略和审查提示约束。
- DSH 与 Antigravity 的 ACP 没有原生审查方法：本地工作区模式下由 CLI 在本机收集材料并发送只读审查提示；引擎会在自己的终端流式回答。远程工作区模式则让 agent 自行检查该工作区。
- 本机 Git 需可用；本地工作区的 `/review` 会在本机只读执行 `git status`、`git diff`、`git show` 和 `git ls-files`。

## 连接 VPS

在客户端的 `~/.ssh/config` 配置专用别名，按实际情况替换示例值。首次连接请先核对服务器主机密钥，并确保该客户端的公钥已获授权。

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
# 核对后退出远程 shell，再从客户端运行
ssh -T -o BatchMode=yes -o StrictHostKeyChecking=yes dev-vps dsh --version
vps-codex doctor dsh -H dev-vps
vps-codex dsh -H dev-vps --local .
vps-codex agy -H dev-vps --local .
vps-codex codex -H dev-vps --local .

# 可选：显式使用 VPS 上的远程工作区
vps-codex dsh -H dev-vps -C /srv/my-project
```

`doctor` 只启动进程和握手，不调用模型。省略引擎名会检查三项，任何一项不可用就返回非零。握手通过后仍需确保引擎已在运行端登录。`-H` 省略 `-C` 和 `--local` 时使用本地当前目录作为工作区；`-C` 指定 VPS 上的远程工作区。VPS 需要支持 POSIX shell，非交互启动脚本不能向标准输出打印欢迎信息。只接受 SSH 主机别名或简单主机名，用户名和端口请写入 SSH 配置。普通连接使用严格主机密钥检查、批处理模式，并关闭端口转发、SSH agent 和 X11 转发。把本地工作区提供给云端 DSH 时，CLI 会另建一条仅绑定回环的临时 SSH 反向隧道，并以随机令牌保护本地 MCP 端点；主机别名必须允许远程转发，且不能预置 `LocalForward`、`RemoteForward` 或 `DynamicForward`。SSH 服务端还需允许远程转发（`AllowTcpForwarding remote` 或 `yes`）并接受回环绑定，无需开放公网端口。消息和会话 ID 经标准输入传输。

本机模式中，文件和命令由本机引擎依其策略处理。VPS 远程工作区模式中由 VPS 引擎处理；使用本地工作区时，项目文件留在本机，云端引擎通过本地工具访问。**CLI 对所有已接入的审批请求默认自动批准，不再逐次确认**；交互模式会显示自动批准的操作预览，但不会阻止执行。自动批准意味着云端模型可以在没有人工确认的情况下修改本机文件、执行本机命令，或批准远端工作区操作；请只在信任的项目、模型和主机下使用。本地工作区模式下，Codex 对 VPS 侧 shell/文件变更的请求仍会被拒绝，DSH 的服务器端 shell 与文件读写/搜索工具仍通过临时 `--patch` 禁用；web、subagent 等其他服务器工具仍可能存在。CLI 还会在 ACP 权限层自动放行本地 MCP 工具；MCP 内部的本地操作同样自动批准。

## 云端引擎使用本地工作区

```sh
cd ~/src/my-project
vps-codex codex -H dev-vps --local .
vps-codex dsh -H dev-vps --local .
```

试着输入「列一下项目目录」「概括 README.md」或「运行项目测试」。每次列目录、读取、修改或执行命令都会自动批准，并在交互模式打印操作预览；编辑时显示路径和变更，执行命令时显示完整命令、工作目录和超时/后台等待设置。读取的内容、工具结果和消息会发送至远端。文件留在本机，无需把整个仓库上传或开放监听端口。工具名中的 `mac_` 只是 Codex 动态工具沿用的名称，操作实际发生在本机。

- 同一套本地工具供 Codex 和 DSH 使用：`mac_list`（DSH 为 `mcp__local__list`）最多显示 200 项；`mac_read`（`mcp__local__read`）读取 UTF-8 文本；`mac_edit`（`mcp__local__edit`）用精确且唯一的片段替换，或在已有目录中创建文件；`mac_exec`（`mcp__local__exec`）在项目内的工作目录运行非交互命令。每个文件最多 128 KiB。
- `mac_exec` 默认不设任务超时；可选 `timeoutSeconds`（1–604800 秒，最多 7 天）。前台调用最多同步等待 `waitSeconds` 秒（默认 40，可设 1–45）；如果命令仍在运行，它继续作为后台任务并返回任务 ID。`background: true`（DSH 为 `mcp__local__exec` 的同名字段）立即返回任务 ID。`mac_job_status`（`mcp__local__job_status`）可立即查询或等待最多 45 秒，`mac_job_cancel`（`mcp__local__job_cancel`）取消任务；CLI 内可用 `/jobs`、`/logs`、`/stop` 查看、读取日志和停止任务；会话关闭时会取消未完成任务并列出被终止的任务 ID。
- `mac_exec` 使用本机 shell（macOS/Linux 为 bash，Windows 为 PowerShell）。stdout 与 stderr 各保留最多 12 KiB，超出时同时保留开头和结尾并标记截断；后台任务日志另保留最多 64 KiB 供 `/logs` 读取。命令以当前用户身份执行，可能访问项目目录之外的文件和网络；自动审批不会拦截这些操作。DSH 的 MCP 客户端默认对单次工具调用限时 60 秒；CLI 在前台等待 40 秒后自动转后台，长任务本身不受这个单次调用限制，模型需轮询任务状态直到完成。
- DSH 本地工作区在 VPS 上使用按本地路径和客户端主机名生成的稳定占位目录 `/tmp/vps-codex-local-<hash>`；CLI 会在启动 DSH 前创建它，`session/new`、`session/resume` 和 `session/list` 都使用该目录。这样 DSH 的工作目录检查能通过，不同本地项目或客户端也不会混用会话列表。升级前创建的 DSH 本地会话绑定在旧目录，可能不再出现在 `/sessions` 中，需要新建会话。
- 工作区只接受项目相对路径，拒绝隐藏路径、常见凭据文件名、链接和越界访问。写入前重新检查原文。文件名规则无法识别正文中的敏感信息，请只选可信项目；自动审批不会补充人工判断。
- Codex 本地工作区模式会给远端请求只读沙箱并关闭 SSH 主机上的 shell 工具，本机命令通过本地动态工具自动批准后执行；VPS 侧的 shell/文件变更请求仍被拒绝。DSH 则通过本地 MCP 服务（随机令牌 + 临时 SSH 反向隧道）访问工作区；CLI 会在云端临时叠加 `--patch` 禁用 DSH 自带的 shell 与文件读写/搜索工具，并自动放行本地 MCP 工具在 ACP 层的权限请求。
- 本地工作区模式不能与 `-C` 同时指定。审批已默认自动通过，因此 `-p` 也可用于本地工作区。切换到其他引擎或工作区前，用 `/local`、`/ssh` 或 `/client` 明确选择。
- 本地 MCP 隧道断开时会话会关闭；下一条输入会尝试恢复引擎会话并重新建立本地工具桥接，引擎不支持恢复时创建新会话。

## 脚本与验证

```sh
vps-codex agy -p '简要说明此项目'
printf '%s\n' '只回复 OK' | vps-codex dsh -p - --json
vps-codex codex -H dev-vps -C /srv/my-project -p '概括目录结构'
vps-codex dsh --resume "$SESSION_ID" -p '继续上个问题'
```

`-p` 输出回答后退出，所有审批请求自动批准；此选项不改变上游已批准的权限。本地工作区也可使用 `-p`。`--json` 逐行输出 `session`、`delta`、可选 `thought`、`tool`、`toolOutput`、`done` 事件。首行含 `id`。错误进入 stderr，失败返回非零。敏感输入请用管道，避免写进 shell 历史或本地参数。

```sh
# 从本仓库根目录执行，无需模型账户或 VPS
npm --prefix cli test
npm pack ./cli
```

单元测试覆盖会话路由、审批、取消、文件约束、本地 MCP 协议、SSH 转发检查、输入编辑器、补全、引导分类、输出截断、后台任务日志/停止、动态工具结果解析、审查材料、回合基线/变更摘要/测试解析和撤销。六种路由的进程测试使用模拟协议端，交互测试通过伪终端验证多行粘贴、实时引导、排队、中断、草稿切换、`/jobs`/`/logs`/`/stop`、空审查，以及回合摘要、`/diff` 和 `/undo`。CI 在 macOS 和 Windows 上运行测试、打包并检查安装后的命令入口。测试不会替你登录。卸载命令为 `npm uninstall -g vps-codex`。
