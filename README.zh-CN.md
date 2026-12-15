# DSH VPS Codex（Codex 桥接）

[English](README.md)

**本地工作区 CLI** · [独立版 VPS Codex CLI](cli/README.md) 支持在本机或 SSH 主机上运行 Codex、DeepSeek Harness 与 Antigravity；连接 SSH 主机时默认把项目工作区保留在本地，并通过本地工具桥接把文件、自动批准的命令和代码审查交给云端引擎，`-C` 则选择 VPS 上的远程工作区。审批请求默认自动批准。CLI 单独安装，无需 DSH Desktop。

从 DeepSeek Harness Desktop 的「VPS Codex」面板使用 SSH 主机上的 Codex。模型会话由 SSH 主机运行，项目命令和文件改动由本机 DSH 处理。面板还支持图片与文本附件、审批与沙箱策略、斜杠命令、真正的回合内引导、原生代码审查、会话级目标、Git 改动抽屉、Git 工作树、历史回放、自动重连，并显示 MCP 服务器状态。

## 在 DSH 工作区里使用 VPS Codex

同时启用支持 VPS Codex 的 `dsh-orac` 后，可以在独立面板连接一次主机，然后在工作区点 **＋**，检查连接并选择 **VPS Codex**。首次发送消息时会为该 DSH 会话建立独立线程。输入、流式回复、停止和审批都使用 DSH 的原生界面。当前工作区决定工具执行目录，独立面板的自动批准和完全访问设置不会沿用。已有面板会话保留在原处。

搭配 ORAC 0.4.0，工作区底栏显示绑定主机的剩余额度。悬浮或用键盘聚焦可查看本地重置时间和最后读取时间。点击刷新会复用该主机已有的连接，离线时标记缓存并隐藏过期窗口。主机选择器也会显示各主机最近的剩余额度。

底栏还显示当前会话的工作目录。DSH 没有显示上下文圆环时，ORAC 根据 Codex 最近一次请求的 Token 数和窗口大小显示使用率。同一主机下的不同会话各自保留上下文读数。

搭配 ORAC 0.4.3 与会话服务 API v2，在 DSH 里于回合运行中发送的插话会通过 `turn/steer` 注入同一个 Codex 回合；同一批的多条消息各自成为一个文本输入项。服务同时提供 `state(sessionId)`，返回当前连接、线程、模型和运行标记。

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
- 原生 `apply_patch` 使用 DSH 的工作区文件系统。UTF-8 文本文件读写上限为 512 KiB，受保护路径和链接不可访问。面板展示写入前后的完整文本，新建目录和删除文件也需要逐项批准。涉及多个路径的补丁，如果后续操作被拒绝，已经批准并写入的改动会保留。
- 「停止本轮」会撤销待处理的审批、取消正在运行的本机命令，并请 Codex 中断本轮。会话中的文本和工具结果会发送给 SSH 主机。所选工作区和近期对话保存在本机 DSH profile 中。

SSH 会话由 DSH 宿主持有而不是面板组件，因此切到其他页面再回来时连接和正在运行的回合都不会中断：面板会直接用实时流重绘，而不是回到连接表单。面板会保存最近连接的主机和工作区，方便一键重连。打开面板时若主机尚未连接，会自动用最近一次使用的配置连接，有保存的会话时直接恢复；只有从未保存过连接、或自动连接失败时，才会停在连接卡片。重连会立即恢复本地保存的会话记录；打开已保存的其他会话时，会回放该会话在主机上的近期历史（见「历史回放」）。已连接时可以直接切换 Codex 模型和推理档位，查看计划、思考过程、Token 用量和账号额度窗口。「历史会话」显示本插件为当前 SSH 主机、本机工作区和执行模式记录的会话，其中的「MCP 服务器」区块列出已连接 Codex 报告的 MCP 服务器。升级时会保留已保存的当前会话。所选模型、推理档位和最近的连接都保存在本机 DSH profile 中。

Codex 的回复按 Markdown 渲染（标题、列表、链接、围栏代码块；仅 `http` 和 `https` 链接可点击），思考过程流式显示在可折叠区块中并标注耗时，等待首个 token 时显示加载状态。本机工具调用保持为紧凑卡片，展示命令、文件 diff 以及实时或最终输出。联网搜索卡片会显示搜索词；Codex 会把搜索结果直接带入模型上下文、不把结果正文回传给客户端，因此卡片会说明这一点，而不是显示空输出。思考过程在连接的 Codex 返回摘要时实时流式展示；部分 Codex 版本（如 0.173.x + ChatGPT 账号）只回传加密推理、不提供摘要文本，此时消息区会用一条提示显示思考 token 数，而不是留一个空的思考块。

断开后，用同一主机和工作区重连会按原模式恢复会话。切换执行模式或启用升级新增的工具时，先断开，再点「新会话」。取消勾选「启用 Codex 原生工具」可使用兼容模式。该模式通过原有动态工具查看 Git 状态、列目录、读取文本、运行 npm 或 Maven 预设，以及在本机批准后运行命令。兼容模式只需要 App Server 的 SSH 连接。

## 面板能力

原生和兼容模式均已取消每轮 32 次本机工具调用的限制。工具审批、沙箱和单次操作的超时设置保持不变。更新后请在当前任务结束时重新启动 DSH 宿主。

### 桌面布局与快捷键

宽窗口左侧显示当前项目的会话，可置顶、切换或打开完整历史。侧栏按 SSH 别名、项目目录和执行模式区分会话。窄窗口点左上角按钮打开侧栏。审批和沙箱选择器在输入框下方。鼠标悬停在消息上可复制原文或将提问放回草稿，代码块单独提供复制按钮。

| 操作 | macOS | Windows |
| --- | --- | --- |
| 搜索命令与会话 | ⌘K | Ctrl+K |
| 搜索键盘快捷键 | ⌘/ | Ctrl+/ |
| 打开最近会话（空闲时） | ⌘⌥1–6 | Ctrl+Alt+1–6 |
| 跳转到待审批操作 | ⌘⌥A | Ctrl+Alt+A |
| 允许或拒绝（审批操作区获得焦点时） | Enter / Esc | Enter / Esc |
| 查找项目文件并引用 | ⌘P | Ctrl+P |
| 切换文件树 | ⌘⇧E | Ctrl+Shift+E |
| 预览文件搜索结果 | ⌥Enter | Alt+Enter |
| 在文件预览中跳转到行 | ⌘L | Ctrl+L |
| 切换侧栏 | ⌘B | Ctrl+B |
| 新建对话 | ⌘N | Ctrl+N |
| 查找已加载的会话消息 | ⌘F | Ctrl+F |
| 上一条或下一条匹配消息 | Shift+Enter / Enter | Shift+Enter / Enter |
| 切换改动视图 | Ctrl+Shift+G | Ctrl+Shift+G |
| 恢复上一条提问 | 空输入框按 ↑ | 空输入框按 ↑ |

快捷键在面板内使用，DSH 或系统可能优先处理部分按键。文件搜索复用本地项目索引，选择结果会插入路径引用。宽窗口可以并排查看对话和 Git 改动。点击差异行号会把路径、行号和代码追加到草稿，发送前可以编辑。

### 浏览和引用项目文件

点击顶部的文件夹图标打开文件树，选择文件即可在标签页中预览。文件搜索中按 Enter 引用路径，按 ⌥Enter 或 Alt+Enter 打开预览。回复中的工作区文件链接和审查结果中的位置也可直接跳转。Git 差异里的「打开工作区文件」展示当前磁盘内容，可能与暂存区版本不同。

搜索时可以输入文件名缩写，也可以粘贴 `host/bridge.js:42` 或 `src/app.ts#L12-L18` 这样的路径和行号。预览支持查找和跳行。点击行号选中一行，按住 Shift 再点另一个行号可以选中一段。代码区获得焦点后，也可以用 **Shift+↑/↓** 扩展选区。

「引用选中行」把文件路径、行号和代码追加到已有草稿，「引用文件」只插入路径。窄窗口下引用后会返回输入框，消息仍由你手动发送。

预览沿用本机工作区的访问规则，只读显示每个 UTF-8 文本文件开头的 1 MiB。打开预览本身不会把文件内容发给 Codex。每轮结束后会重新读取当前文件，保留阅读位置。文件内容有变化时会清除旧选区，避免行号错位。

### 计划模式

宿主通过实验性 `collaborationMode/list` 确认同时支持 `plan` 和 `default` 且已选择模型时，输入框显示「计划模式」，也可用 `/plan` 切换。选择按会话保存在本机，随下一轮发送。完成计划后可点「按计划实施」，它会切回普通模式并准备一条草稿，仍需手动发送。原审批与沙箱设置保持不变。

### 测试连接

连接卡片上的「测试连接」会检查 SSH 主机是否可达、Codex 是否已安装并登录，结果显示 Codex 版本和登录状态（如 `✓ codex 0.173.0 · 已登录`），失败时显示原因。已保存的连接也可以运行同样的检查。

### 附件：图片与文本文件

可以用三种方式给消息添加图片：从剪贴板粘贴（Windows 按 Ctrl+V，macOS 按 Cmd+V）、把图片文件拖进输入区，或点「添加图片」按钮选择文件。支持 PNG、JPEG、WebP 和 GIF 格式，面板会校验图片类型和解码后的实际大小。每条消息最多 4 张图片，单张不超过 4 MB，总计不超过 10 MB；文件不是图片、图片过大或超过 4 张时，面板会给出说明。选中的图片以标签形式显示文件名和大小，发送前可逐张移除。只发图片、不写文字也可以。会话中的图片在本次会话内显示为缩略图，点击可在面板内放大，再次点击或按 Esc 关闭；重启后缩略图会变成带文件名的占位标签，因为图片数据不落盘。

「添加文件」按钮（以及把非图片文件拖进输入区）还支持纯文本文件：最多 5 个，单个不超过 256 KB，总计不超过 1 MB。面板按文本读取并拒绝二进制内容。文本附件以围栏代码块写入本轮的 turn input，会话中只显示带文件名和大小的标签，用户消息里记录的是文件名和大小。二进制文件或超出限制的文件会在发送前被拒绝并给出说明；只添加附件、不写文字也可以发送。

### 审批与沙箱策略

工具栏上的「审批」和「沙箱」控件设置当前连接使用的 Codex 审批策略和沙箱策略：

- 审批：不可信、需要时请求、从不。
- 沙箱：只读、工作区写入、完全访问。

修改立即生效，并显示「策略已更新」提示；不支持的策略或无效取值会显示错误。「完全访问」会先弹出二次确认：它放宽的是 Codex 自身的沙箱策略，本机工具仍在本 profile 的 DSH shell 沙箱内执行。勾选「启用 Codex 原生工具」时，「审批」下拉提供「运行本机命令前先询问」和「自动批准全部」两个选项（Codex 自身的审批策略固定为「从不」，由 DSH 接管工具审批）。「沙箱」下拉提供「工作区写入」（默认）和「完全访问（跨沙箱）」：跨沙箱会让 DSH 执行的本机命令可以访问项目目录之外的路径，Codex 自身的线程策略仍保持 `workspace-write`；选中前会先弹出二次确认。兼容模式支持全部审批策略和沙箱策略。已保存的连接会记录当前策略，并显示类似 `从不 · 工作区写入` 的摘要。

### 自动批准本机命令

自动批准已并入「审批」下拉，对应「自动批准全部」选项，默认关闭。选中后会先弹出二次确认；开启后，原本需要审批的本机命令、文件写入、创建目录和删除等操作会直接执行，不再逐条等待审批卡片。该设置对本 DSH profile 内的所有连接生效。由于这些操作可能修改文件或访问网络，只建议对你完全信任的主机和工作区开启。开启期间，执行的工具行会显示「自动批准」徽标，该设置保存在本机 DSH profile 中，重启或重连后依然生效。在同一「审批」下拉中选择「运行本机命令前先询问」（原生模式）或某个审批策略（兼容模式）即可关闭自动批准，回合进行中也可以关闭。

### 输入框、引用与后续消息

输入框是一个圆角整体。输入提示词后按 **Enter** 发送，**Shift+Enter** 换行，输入法组合过程中的 Enter 不会误发送；发送快捷键可在「设置」中修改。回合运行中，输入框为空时圆形发送按钮会变成**停止**按钮。此时输入的内容由手形按钮决定是排队还是引导：

- **排队**（默认）会在本轮结束后依次发送追问。可在输入框上方编辑、上移或移除消息，也可以暂停整个队列。纯文本消息可以直接用来引导当前回合。
- **引导**通过 `turn/steer` 把文字加入正在运行的回合；它会立即显示为带引导标记的用户消息，Codex 无需等本轮结束即可处理。

引导要求当前回合已经启动。若宿主明确返回回合已结束，面板会将消息转入队列。带附件的追问始终排队。如果无法确认消息是否送达，队列会暂停，请先核对会话记录再恢复发送。输入框工具条上的模型标签显示当前模型与推理档位，点击可切换模型。草稿按会话保存在浏览器中。

### 引用

在输入框输入 **@** 打开引用面板，输入内容会实时过滤，结果按类型分组。只输入 `@`、还未输入字符时不会发起查询。

- 文件与目录来自以工作区为根的 `fuzzyFileSearch`。选择后插入带 `@` 前缀的工作区相对路径（含空格时加引号，目录末尾带 `/`）。
- 技能来自 `skills/list`，插入为 `$名称`。
- 应用来自 `app/installed`，插入为 `@名称`。
- 插件来自 `plugin/installed`，插入为 `@名称`。
- 分支来自本地分支缓存（最多每 30 秒刷新一次），插入为 `@名称`。

某个来源失败时会静默跳过：面板保留已加载的其他结果，宿主在部分来源不可用时返回 `partial`。文件候选还会回退到桥接器自己的工作区遍历。引用查询特意使用 `app/installed` 和 `plugin/installed`，而不是 `app/list` 或 `plugin/list`：完整列表可能超过 2 MB 的 RPC 帧上限，导致连接断开。

### 目标

每个 Codex 会话可以带一个目标。目标包含 `objective`、状态（`active`、`paused` 或 `complete`）、可选的 `tokenBudget`，以及进度计数 `tokensUsed` 和 `timeUsedSeconds`。面板在连接后读取一次目标，并缓存在 `snapshot.goal`；Codex 的 `thread/goal/updated` 通知会让它保持最新。目标处于活动状态时，输入框工具条会显示「目标」标签；打开后可查看目标内容、状态和 Token 进度，也可以清除目标。对应的宿主 action 是 `goal`：

- `act('goal',{action:'get'})` 刷新当前会话的目标。
- `act('goal',{action:'set',objective,status?,tokenBudget?})` 设置或更新目标。
- `act('goal',{action:'clear'})` 删除目标。

目标按会话隔离；切换会话时显示该会话自己的目标。

### 代码审查

打开「变更 → 审查代码改动」，选择未提交改动、对比基线分支或单个提交。确认范围后点击「开始审查」，输入框会保留原有草稿。输入 `/review` 则直接审查未提交改动。

原生模式下，宿主通过 `review/start` 将选定的目标交给 Codex。

- `{type:'uncommittedChanges'}`：默认，审查已暂存、未暂存和未跟踪的改动。
- `{type:'baseBranch',branch}`：传入 `branch`，审查相对某个基线分支的改动。
- `{type:'commit',sha,title?}`：传入 `sha`（可选标题），审查某个提交。

兼容模式下，若本机 Shell 可用，桥接插件会在本机生成所选范围的 Git 差异，以 `custom` 目标交给 Codex。分支对比涵盖从共同祖先到 HEAD 的已提交改动，单个提交只发送该提交的补丁。审查未提交改动时会发送 Git 状态及已跟踪文件的改动，未跟踪文件只列路径。审查文本超过 120,000 个字符时会截断并标明。

审查进行中，会话上方显示「Codex 正在审查…」横幅。Codex 退出审查模式后，`snapshot.review.state` 变为 `complete`，面板显示审查报告：当前 App Server 版本以 Markdown 文本返回报告（作为摘要显示，最多 4,000 字符），只有服务端提供结构化发现时才会渲染发现卡片（严重级别徽标、标题、正文和 `path:line`，最多 40 条）。如果本轮结束或失败时没有审查结果，审查仍会以 `complete` 收尾并给出说明性摘要，同时在会话中追加一条灰色提示。Codex 上报的当前回合 diff 也会暴露为 `snapshot.diff`（尾部最多保留 400,000 字符）。

### 改动与审查抽屉

标题栏的「变更」按钮显示当前分支和变更文件数。打开后可检查工作区。

- 已暂存、未暂存和未跟踪的路径，以及当前分支的相对领先/落后提交数。
- 按路径筛选后，按 Enter 打开第一项。用左右箭头切换匹配项。同一文件的已暂存和未暂存版本会分开显示。筛选只影响列表，「全部暂存」和「全部取消暂存」仍作用于全部文件。
- 未跟踪的文本文件可以直接预览为新增内容，无需暂存。Git 差异预览最多 200,000 字节，超出时标记为已截断。
- **暂存**、**取消暂存**、**全部暂存**、**全部取消暂存** 和 **还原** 操作。未跟踪文件不能还原，因为还原只恢复已被 Git 跟踪的文件。
- 刷新会重新读取文件列表和当前选中的差异。回合结束后面板也会自动刷新。

#### 给代码行写评论

展开「最近的 Codex 改动」或在「变更」中选择文件，即可切换统一视图和并排对比、打开自动换行，或将当前版本标为已查看。点击代码段标题可以折叠或重新展开。面板会记住视图和换行偏好。

点击行号可把代码直接引用到输入框。点击旁边的 **＋** 写评论，按 **⌘Enter** 或 **Ctrl+Enter** 保存，按 **Esc** 取消本次编辑。在「审查意见」中可以编辑、删除、单条加入草稿或全部加入草稿。每条评论都附带来源、文件路径、修改前或修改后的行号及原始代码片段。刷新发现差异变化时，原评论会标记为「较早版本」并保留原片段。

待处理评论按项目和会话分开保存在内存中，切换面板后仍可继续写。重载插件前请先加入草稿。只有发送消息后，Codex 才会收到评论。

抽屉需要 `capabilities.changes`，也就是需要宿主 Shell；本机 Shell 不可用时，面板会说明改动功能已禁用。对应的宿主 action 是 `changes`：

| 请求体 | 结果 |
| --- | --- |
| `{op:'status'}` | `{status:{branch,ahead,behind,clean,staged,unstaged,untracked}}` |
| `{op:'diff',path,staged?}` | `{diff:{patch,truncated}}` |
| `{op:'diff',path,untracked:true,expected:{connectionId,threadId}}` | 本地文本预览 `{diff:{patch,truncated}}` |
| `{op:'stage'\|'unstage'\|'revert',path}` | `{ok:true}` |
| `{op:'stageAll'\|'unstageAll',paths?}` | `{ok:true}` |

改动操作使用以下错误码：

| 错误码 | 含义 |
| --- | --- |
| `invalid_workspace` | 工作区缺失，或不是绝对路径的目录。 |
| `invalid_path` | 路径是绝对路径、为空、包含 `..`，或存在其他安全问题。 |
| `invalid_action` | 请求的改动操作不是受支持的操作之一。 |
| `invalid_request` | 请求体格式错误，或缺少 `path` 等必需字段。 |
| `not_tracked` | 对 Git 未跟踪的文件请求了还原。 |
| `git_failed` | Git 已运行但以错误结束，消息中带有 stderr 详情。 |
| `no_head` | 仓库还没有第一次提交，因此无法取消暂存。 |

### 工作树

Git 工作树让 Codex 在隔离的分支上工作，而不影响主检出。对应的宿主 action 是 `worktrees`：

- `act('worktrees',{op:'list'})` 返回每个工作树的路径、分支、HEAD，以及它是否为当前工作树。
- `act('worktrees',{op:'create',name})` 在 `<workspace>/.codex/worktrees/<name>` 创建工作树，并新建分支 `codex/<name>`。名称需匹配 `[a-z0-9][a-z0-9._-]{0,40}`。创建成功后，插件会把 `.codex/` 幂等写入 `.git/info/exclude`，因此工作树不会在主检出中显示为未跟踪文件。
- `act('worktrees',{op:'remove',path,force?})` 移除 Git 为当前工作区报告的工作树。主工作区不能移除；`force` 用于移除带有本地改动的工作树。通常的目标是在这里创建的工作树。

`act('branches')` 列出本地分支并标记当前分支，「工作树」面板用这些 action 创建工作树并移除自己创建的工作树。工作树功能需要 `capabilities.changes`（宿主 Shell）。

### 工作空间管理

点击面板标题栏上的工作空间标签可打开工作空间管理。它显示当前 SSH 主机和项目目录，并列出已保存的主机与工作区组合（含执行模式和最近使用时间）。选择其他条目会断开并重新连接到该工作区（沿用其保存的模式）；移除条目需二次确认。**添加工作区** 需要 SSH 主机别名和绝对项目路径，**浏览…** 可在本机文件系统中挑选目录；**添加并连接** 会保存该组合并打开会话。回合运行期间禁止切换。

### 斜杠命令

在消息开头输入 `/` 时，输入框上方会弹出「命令」面板，并按输入内容过滤。用上下方向键选择，Enter 执行所选命令，Esc 关闭。可用命令取决于当前连接：

- `/compact`：压缩上下文，完成后以系统提示告知。
- `/status`：打开「会话状态」浮层，显示已登录账号、5 小时和本周额度（显示的是**剩余**百分比，即 `100 − 已用`）、Token 与上下文占用、会话 ID 和模型、当前策略，以及连接的主机别名和工作区。按 Esc 或点击浮层外部关闭。
- `/help`：以系统提示列出可用命令。
- `/new`：开始新会话。
- `/review`：对未提交的改动启动原生代码审查。

只有匹配到的命令会被拦截，其余文本（包括未匹配的 `/` 输入）仍作为普通消息发给 Codex。命令结果、上下文压缩完成、Fork 成功和审查完成等系统提示以会话中的灰色条目显示。

### 历史回放

重连时，或打开已保存的会话时，面板会自动回放近期记录：消息、思考过程、工具调用（命令、补丁、MCP 调用、联网搜索和子代理活动）、图片和压缩提示。回放最多保留最近 160 条；条目更多时 `snapshot.history.truncated` 为 true，表示当前只是部分回放。会话加载期间，消息区显示「正在加载历史消息…」，加载完成后滚动到最新消息；回放的条目不会像实时输出那样播放动画。

临时断线后的重连会立即恢复本地保存的记录；打开另一个已保存会话时，会从 Codex 主机读取该会话的近期条目。宿主通过分页的 `thread/items/list` 读取历史，而不是带 `includeTurns` 的 `thread/read`，因为过大的 `includeTurns` 响应会超过 2 MB 的 RPC 帧上限并断开连接。如果 Codex 未实现 `thread/items/list`，历史回放会以空列表开始，而不会导致连接失败。

### 输入请求

Codex 可以在回合进行中请求用户输入。待处理的请求暴露为 `snapshot.inputRequest`，并在面板中显示为弹窗；同一时间只有一个请求，新请求会取消前一个。

- `type:'toolInput'`：来自 `item/tool/requestUserInput`，包含最多 8 个问题。每个问题可有选项、自由回答（`isOther`）和密文标记（`isSecret`）。面板收集答案后调用 `act('answer',{id,answers})`，其中 `answers` 把问题 id 映射为字符串或字符串数组。
- `type:'mcpElicitation'`：来自 `mcpServer/elicitation/request`，由 `serverName` 标识 MCP 服务器。面板提供**接受**、**拒绝**和**取消**，调用 `act('answer',{id,action:'accept'|'decline'|'cancel',content?})`；接受时 `content` 会原样传回。

未回答的请求会在 15 分钟后自动关闭：工具输入以空答案结束，MCP elicitation 按拒绝处理。回合结束时也会取消待处理请求。答案在宿主端会经过校验和截断。

### 跟进正在执行的任务

进度栏显示已用时间和正在执行的操作。待审批命令默认展开，点击**查看审批**可跳回对应位置。连续三次及以上成功的工具调用会合并折叠。Codex 返回回合补丁后，展开**最近的 Codex 改动**即可逐文件查看增删行数和补丁。Git 抽屉单独显示工作区改动。

切到 DSH 其他页面时，队列会继续运行。停止当前回合、回合执行失败或 SSH 连接变更时，队列会暂停。切换会话后，侧栏会显示原会话的待发数量。回到原会话，点击**继续发送**即可恢复。排队消息和附件只保存在内存中，重载插件或退出 DSH 后会清空。

### 桌面通知与设置

标题栏的齿轮按钮打开「设置」，其中包含以下显示偏好：

- **发送快捷键**：**Enter 发送**（Shift+Enter 换行）或 **Cmd/Ctrl+Enter 发送**。
- **跟进默认方式**：**排队**或**引导**。只有当连接的主机声明 `capabilities.steer` 时才会使用引导，否则后续消息保持排队。
- 开启**桌面通知**后，窗口隐藏或切到 DSH 其他页面时，待审批、需要补充信息以及任务完成都会触发系统提醒。开启时会向浏览器请求通知权限。无法获取权限或被拒绝时，该选项会禁用并说明原因。`Notification.permission` 缺省时按未授权处理。

这些偏好保存在面板的本地设置中（`dshcb:settings:v1`），重连和重启后仍然有效；它们只影响显示，不会改变宿主端的连接列表。

### 断线重连

如果看到「与 DSH 的连接中断，正在重连…」，面板会保留上次的会话画面，收到最新状态后恢复发送。浏览器会自动重连事件流。如果事件流已彻底关闭，插件会在 1.5 秒后重试，连续失败时逐次延长等待时间，最长 15 秒。切换页面再回来会复用同一条事件流。

SSH 连接中断后，DSH 宿主会自动重试。顶部显示黄色「连接中断，正在重连…」横幅，说明当前是第几次尝试、最多尝试几次，以及下次重试前的等待秒数。「立即重试」马上用相同的主机和工作区重连，「停止重连」则断开连接。所有尝试都失败后，横幅变为红色并显示「重连失败」，同时提供重试按钮。重连会恢复同一主机和工作区已保存的会话，并立即恢复本地保存的记录。

### 历史会话操作

打开「历史会话」，把鼠标移到某条会话上，通过「更多操作」（⋯）菜单可以内联重命名、Fork、归档或取消归档，以及二次确认后删除。Fork 会调用宿主的 `fork` action，在 Codex 中排除已有回合并分叉当前会话，新会话成为当前会话。已归档的会话带有「已归档」标记，删除操作无法撤销；当前打开的会话不能删除，需要先切换到其他会话。每次操作后列表都会刷新，当前会话保持高亮。

### MCP 服务器

「历史会话」抽屉中的「MCP 服务器」区块列出 Codex 报告的 MCP 服务器。每条显示状态点（「就绪」「错误」或「未连接」）、服务器名称、工具数量，以及 Codex 提供时的认证状态。点「刷新 MCP 服务器」可重新查询；区块会按情况显示加载中、空列表或加载失败状态。

### 能力字段

宿主通过 `snapshot.capabilities` 告诉面板当前会话支持哪些能力：

| 字段 | 含义 |
| --- | --- |
| `projectFiles` | 已连接的宿主支持本地文件树和只读预览。 |
| `native` | 当前会话是否使用 Codex 原生工具（`exec_command` 和 `apply_patch`），而不是 DSH 动态工具。 |
| `approvalPolicies` | 当前连接允许的审批策略：兼容模式为 `untrusted`、`on-request`、`never`；原生模式只有 `never`。 |
| `sandboxes` | 当前连接允许的沙箱模式：兼容模式为 `read-only`、`workspace-write`、`danger-full-access`；原生模式只有 `workspace-write`。 |
| `slash` | 已连接宿主声明的斜杠命令 ID：`compact`、`status`、`help`、`new`、`review`、`goal`。 |
| `steer` | 是否可以用 `turn/steer` 引导运行中的回合。 |
| `changes` | 是否可以使用 Git 状态、diff、暂存/取消暂存/还原以及工作树操作；需要已连接的工作区和宿主 Shell。 |

## 协议兼容性

本插件已在 Linux VPS 上按 Codex CLI **0.173.0** 的 App Server v2 协议实测。其他版本缺少可选方法时会平稳降级：当 Codex 对请求返回 JSON-RPC `-32601`（找不到方法）时，引导、审查、目标更新、Fork 和压缩会分别报出对应的 `*_failed` 错误，历史回放则以空列表开始，而不会关闭连接。

以下服务器发起的请求会被显式处理：

| Codex 请求 | 面板处理 |
| --- | --- |
| `item/commandExecution/requestApproval` | 在 App Server 层拒绝。这里 Codex 不直接执行本机命令；命令由 DSH 在其 Shell 沙箱中运行，并使用 DSH 自己的审批卡。 |
| `item/fileChange/requestApproval` | 同样在 App Server 层拒绝；文件改动由 DSH 应用，并使用 DSH 自己的审批卡。 |
| `item/permissions/requestApproval` | 在会话中显示为审批卡；开启「自动批准」时直接批准。 |
| `item/tool/requestUserInput` | 显示为多问题输入弹窗（`snapshot.inputRequest`，类型 `toolInput`）。 |
| `mcpServer/elicitation/request` | 显示为接受/拒绝/取消弹窗（类型 `mcpElicitation`）。 |
| `account/chatgptAuthTokens/refresh` | 以 `auth_refresh_unsupported` 拒绝：SSH 会话使用主机的 Codex 账号，无法刷新桌面端 Token。 |
| `attestation/generate` | 以 `unsupported_request` 拒绝：SSH 会话无法进行设备证明。 |
| 旧版 `applyPatchApproval` / `execCommandApproval` | 与当前逐项审批方法一样拒绝。 |
| 其他未知请求 | 以 `unsupported_request` 兜底拒绝；Codex 收到 JSON-RPC 错误后会话继续运行。 |

## 开发与验证

使用 Node.js 24 运行 `npm ci`、`npm run check` 和 `npm test`。运行 `npm run bundle -- windows` 或 `npm run bundle -- macos`，在 `dist/` 生成安装包。

面板通过 `/api/dsh-codex-bridge/<action>` 下的 POST action 与宿主通信。成功时返回 `{ok:true,...}`；失败时返回 `{code,detail}`，并带有稳定的错误码。这些新功能使用的 action 如下：

| Action | 请求体 | 结果 |
| --- | --- | --- |
| `send` | `{text,images?,files?}`；图片为 `{name,mime,dataUrl}`，文本文件为 `{name,text}` | `{images:[{id,name,mime,size,preview}]}` |
| `steer` | `{text}` | `{ok:true}`；文字被加入运行中的回合。 |
| `review` | `{branch?}` 或 `{sha?,title?}` | `{ok:true}`；进度在 `snapshot.review`。 |
| `goal` | `{action:'get'\|'set'\|'clear',objective?,status?,tokenBudget?}` | `{goal}` |
| `answer` | `{id,answers}` 或 `{id,action:'accept'\|'decline'\|'cancel',content?}` | `{ok:true}` |
| `changes` | `{op,path?,staged?,paths?}`（见上方改动表） | `{status}` / `{diff}` / `{ok:true}` |
| `worktrees` | `{op:'list'\|'create'\|'remove',name?,path?,force?}` | `{worktrees}` / `{path,branch}` / `{ok:true}` |
| `branches` | `{}` | `{branches:[{name,current}]}` |
| `fork` | `{threadId?}`；默认当前会话 | 更新后的 snapshot |
| `mentions` | `{query,limit?}` | `{entries,plugins,partial}` |

可以用 DSH 0.2.1-rc.5 的 CLI 入口和对应平台的安装包运行冒烟测试。测试使用隔离的 DSH profile 和模拟 SSH 对端，覆盖原生模式与兼容模式，无需 Codex 账号或 VPS。

```sh
node scripts/smoke.mjs /path/to/dsh/lib/bin.js dist/dsh-codex-bridge-0.9.0-windows.tgz
```

CI 分别在 Windows 和 macOS 上运行检查、单元测试和安装包冒烟测试，并上传对应安装包。

MIT 授权。
