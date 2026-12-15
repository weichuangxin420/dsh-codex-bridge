# DSH VPS Codex (Codex Bridge)

[简体中文](README.zh-CN.md)

**Local-workspace CLI** · The [standalone VPS Codex CLI](cli/README.md) switches between Codex, DeepSeek Harness and Antigravity locally or on an SSH host. By default with an SSH host, the CLI keeps the project workspace local and bridges local files, automatically approved commands and code reviews to the cloud engine; `-C` selects a remote workspace instead. Approval requests are auto-approved by default. Install it separately from the desktop plugin.

Use Codex on an SSH host from the **VPS Codex** panel in DeepSeek Harness Desktop. The SSH host runs the model session; DSH handles commands and file changes in a project directory on your computer. The panel also supports image and text attachments, approval and sandbox policies, slash commands, true in-turn steering, native code review, thread goals, a Git changes drawer, Git worktrees, conversation history replay, automatic reconnection, and MCP server status.

## Using VPS Codex in a DSH workspace

With a compatible version of `dsh-orac` enabled, connect to your host once in the panel. Click **+** in a DSH workspace, check the saved connection and choose **VPS Codex**. The first message starts a dedicated Codex thread for that session. DSH handles the composer, streaming, cancellation and approval prompts. Tools use the selected workspace. The panel keeps its own history, auto-approval and full-access preferences separate.

With ORAC 0.4.0, the workspace footer shows remaining quota for the bound host. Hover or focus to see local reset times and the last reading. Click to refresh using an existing connection. Offline values are marked as cached and expired windows disappear. The host picker also shows the last available percentages.

The footer also shows the session's working directory. When DSH has no context meter, ORAC uses the latest request's token count and context window from that Codex thread. Sessions on the same host keep separate context readings.

With ORAC 0.4.3 and API version 2 of the ORAC session service, steering messages sent from DSH while a turn is running are injected into that same Codex turn through `turn/steer`. Several pending messages become separate text input items. The service also exposes `state(sessionId)` for the live connection, thread, model and running flag.

## Requirements

- DSH Desktop 0.2.1-rc.5 for Windows or macOS, with a sandbox-capable shell and your development tools on its `PATH`.
- OpenSSH available to DSH. Use a host alias in `%USERPROFILE%\.ssh\config` on Windows or `~/.ssh/config` on macOS.
- A Linux or macOS SSH host with Codex signed in and on the non-interactive SSH `PATH`. Native mode uses the experimental Codex App Server and Exec Server protocol from Codex CLI 0.173.0. Signing in to Codex on the SSH host is sufficient. DSH and OpenSSH provide the desktop runtime.

## Prepare the SSH host

Install Codex CLI on the SSH host with `npm install -g @openai/codex@0.173.0`. Sign in there with `codex login` or `codex login --device-auth`. Verify the SSH server host key in your terminal before connecting from DSH. Load passphrase-protected keys into the SSH agent, then verify the alias from your desktop.

```sh
ssh -T -o BatchMode=yes -o StrictHostKeyChecking=yes codex-vps codex --version
```

Use a dedicated alias for native mode. Keep it free of inherited `LocalForward`, `RemoteForward` and `DynamicForward` entries, and allow forwarding on that alias. The SSH server must allow remote forwarding for this account (`AllowTcpForwarding remote` or `yes`) and honor the requested loopback bind (`GatewayPorts no` or `clientspecified`). The plugin opens one temporary reverse tunnel to a loopback-only WebSocket protected by a per-connection bearer token. You do not need to open a public executor port.

The plugin starts `env CODEX_EXEC_SERVER_URL=none codex app-server --listen stdio://` and registers the DSH endpoint for native threads. Keep the cloud Codex configuration free of an overriding `environments.toml`. If the host uses an outbound proxy, make its HTTPS proxy settings available in the non-interactive launch path for Codex. [Upstream Exec Server protocol](https://github.com/openai/codex/blob/rust-v0.173.0/codex-rs/exec-server/README.md)

## Install on Windows or macOS

Download the package for your platform from [Releases](https://github.com/weichuangxin420/dsh-codex-bridge/releases) and run `tar -xzf <archive>`. In DSH Desktop, open **Plugins** and add the extracted `package` directory. The archive includes its WebSocket dependency. Open **Codex** from the sidebar. The macOS package supports Apple silicon and Intel DSH installations.

With the standalone DSH CLI, run `dsh plugin --profile web add <absolute-path-to-package>`, then `dsh web`. To use a local source checkout as the package directory, run `npm ci` in it first.

## Run a conversation

Enter the SSH alias and an absolute local project path. Select **Test connection** to check the SSH host, the installed Codex version, and sign-in state, or go straight to **Connect**. New profiles start with **Use native Codex tools** selected. Try asking Codex to inspect a project file, apply a small patch, and run the project's tests.

- Native commands use `exec_command` through the local DSH sandbox. Review the full command and working directory before approval. The panel shows live output, then the output and exit code. Shell execution is non-interactive and uses a 180-second requested limit.
- Native `apply_patch` uses DSH's workspace filesystem. Text reads and edits are limited to 512 KiB per file, and protected paths and links are excluded. The panel shows a proposed write with the before and after text, or a separate approval for creating a directory or deleting a file. A patch affecting several paths can leave already approved changes applied if a later operation is declined.
- **Stop turn** cancels pending approvals and running local commands and asks Codex to interrupt the turn. The SSH host can see the text and tool results sent during the conversation. The selected workspace and recent conversation are stored in the local DSH profile.

The SSH session lives in the DSH host rather than in the panel, so switching to another page and coming back keeps the connection and the running turn alive: the panel repaints from the live stream instead of showing the setup card. The panel remembers recent host and workspace pairs so you can reconnect in one click. When the panel opens on a disconnected host it reconnects the most recent configuration automatically, resuming the saved conversation when one exists; the setup card only appears when nothing has been saved yet or the automatic attempt failed. Reconnecting restores the saved transcript immediately, and opening a saved conversation replays its recent server history (see **History replay**). While connected you can switch the Codex model and reasoning effort, and follow the plan, reasoning stream, token usage, and account rate-limit windows. **History** shows conversations recorded by this bridge for the current SSH host, workspace, and execution mode; its **MCP servers** section lists the servers the connected Codex reports. On upgrade, the previous active conversation is retained when available. The selected model, effort, and saved connections live in the local DSH profile.

Codex replies render as Markdown (headings, lists, links, and fenced code blocks; only `http` and `https` links become clickable), its reasoning streams into a collapsible block with a duration, and a loading state appears while the first token is pending. Desktop tool calls stay visible as compact cards showing the command, the proposed file diff, and the live or final output. Web-search cards show the search query; Codex keeps search results in the model context and does not return their text to the client, so the card explains that instead of rendering an empty output. Reasoning text streams when the connected Codex returns summaries; some Codex builds (for example 0.173.x with a ChatGPT plan) stream only encrypted reasoning, so the feed reports the reasoning token count with a short notice instead of leaving an empty thinking block.

Reconnecting to the same host and project resumes the saved thread in its original mode. To switch modes or enable tools added after that thread started, disconnect and select **New conversation**. Clear **Use native Codex tools** for compatibility mode. That mode uses the existing dynamic tools for Git status, listing files, reading text, running npm or Maven test presets, and running approved local commands. It only needs the App Server SSH connection.

## Panel capabilities

### Test a connection

**Test connection** on the setup card checks that the SSH host answers, that Codex is installed, and whether Codex is signed in. It reports the Codex version and sign-in state, for example `✓ codex 0.173.0 · signed in`, or the reason the check failed. The same check is available for a saved connection.

### Attachments: images and text files

Attach images to a message in any of three ways: paste from the clipboard (Ctrl+V, or Cmd+V on macOS), drag files onto the composer, or use the **Attach image** button. PNG, JPEG, WebP, and GIF images are supported. The panel validates the image type and decoded size. A message can carry up to four images, each 4 MB or smaller, and 10 MB in total; the panel explains when a file is not an image, an image is too large, or more than four are attached. Selected images appear as chips with the file name and size, and each can be removed before sending. Images can be sent without text. In the conversation, images you send in the current session render as thumbnails; click one to enlarge it inside the panel, and click again (or press Esc) to close it. After a restart the thumbnail becomes a labeled placeholder, as image data is not stored on disk.

The **Attach file** button (and dropping a non-image file) accepts plain-text files as well: up to five files, 256 KB each, and 1 MB in total. The panel reads each file as text and rejects binary content. Text attachments are sent as fenced blocks in the turn input, while the conversation shows a chip with the file name and size; the user message stores only the file names and sizes. Binary or oversized files are rejected before sending with an explanation. An attachment-only message is allowed.

### Approval and sandbox policies

The **Approval** and **Sandbox** controls in the toolbar set the Codex approval policy and sandbox policy for the current connection:

- Approval: **Untrusted**, **On request**, or **Never**.
- Sandbox: **Read only**, **Workspace write**, or **Full access**.

Changes take effect immediately and show a **Policy updated** confirmation; an unsupported or invalid change shows an error. **Full access** asks for confirmation first; it relaxes Codex's own sandbox policy for the conversation, while local tools still execute inside the DSH shell sandbox for this profile. In native mode the **Approval** dropdown offers **Ask before running local commands** and **Auto-approve everything** (Codex's own approval policy stays **Never** because DSH handles tool approvals itself). The **Sandbox** dropdown offers **Workspace write** (default) and **Full access (cross-sandbox)**: cross-sandbox lets the desktop commands that DSH executes reach paths outside the project directory through the DSH shell, while Codex's own thread policy remains `workspace-write`; selecting it asks for confirmation first. Compatibility mode supports every approval policy and sandbox policy. Saved connections record the policies in use and show a summary such as `Never · Workspace write`.

### Auto-approving local commands

Auto-approving lives in the **Approval** dropdown as the **Auto-approve everything** entry; it is off by default. Selecting it asks for confirmation first, because desktop actions that would otherwise require approval then run immediately instead of waiting for a per-action confirmation card, including shell commands, file writes, directory creation, and deletions. The setting applies to every connection in this DSH profile. Only enable it for hosts and workspaces you fully trust. While it is on, executed local tools show an **Auto-approved** badge, and the setting is stored in the local DSH profile so it survives restarts and reconnects. Selecting **Ask before running local commands** (native mode) or one of the approval policies (compatibility mode) in the same dropdown turns auto-approving off again, even while a turn is running.

### Composer, mentions, and follow-ups

The composer is one rounded box. Type a prompt and press **Enter** to send; **Shift+Enter** starts a new line, and an Enter pressed while an input method is composing is ignored. The send shortcut can be changed in **Settings**. While a turn is running and the composer is empty, the round send button becomes **Stop**. A typed follow-up is queued or steered by the hand button:

- **Queue** (the default) sends follow-ups in order after the current turn. Above the composer, you can edit a message, move it up, remove it, pause the queue or steer the active turn with a text-only message.
- **Steer** adds the text to the running turn through `turn/steer`; it appears immediately as a steer-flagged user message and Codex can act on it without waiting for the turn to finish.

Steering requires an active turn. If the host reports that the turn has ended, the panel queues the message. Attachments always use the queue. If delivery is uncertain, the queue pauses so you can check the conversation before resuming. The model chip shows the current model and reasoning effort and opens the model menu. Drafts are kept per conversation in the browser.

### Mentions

Type **@** in the composer to open the mention palette; it filters as you type and groups matches by kind. A bare `@` does not query anything until you type a character.

- Files and directories come from `fuzzyFileSearch` rooted at the workspace. Choosing one inserts an `@`-prefixed relative path (quoted when it contains spaces, with a trailing `/` for directories).
- Skills come from `skills/list` and are inserted as `$name`.
- Apps come from `app/installed` and are inserted as `@name`.
- Plugins come from `plugin/installed` and are inserted as `@name`.
- Branches come from the local branch cache, refreshed at most every 30 seconds, and are inserted as `@name`.

A mention source that fails is skipped silently: the palette keeps the results that loaded, and the host reports `partial` when some source was unavailable. File suggestions also fall back to the bridge's workspace traversal. The mention lookup deliberately uses `app/installed` and `plugin/installed` rather than `app/list` or `plugin/list`: those full lists can exceed the 2 MB RPC frame limit and disconnect the session.

### Goals

Each Codex thread can carry one goal. A goal has an `objective`, a `status` (`active`, `paused`, or `complete`), an optional `tokenBudget`, and progress counters `tokensUsed` and `timeUsedSeconds`. The panel reads the goal once after connecting and caches it in `snapshot.goal`; Codex's `thread/goal/updated` notifications keep it current. While the goal is active, a **Goal** chip appears in the composer bar. Open it to see the objective, status, and token progress, or clear the goal. The underlying host action is `goal`:

- `act('goal',{action:'get'})` refreshes the current thread goal.
- `act('goal',{action:'set',objective,status?,tokenBudget?})` sets or updates it.
- `act('goal',{action:'clear'})` removes it.

A goal is scoped to the active thread; switching conversations shows that thread's own goal.

### Reviews

Use **Changes → Review code changes** to choose uncommitted changes, compare with a base branch, or enter a commit SHA. Check the scope and click **Start review**. The composer keeps your draft. The `/review` command starts a review of uncommitted changes immediately.

In native mode the host sends the selected target to Codex via `review/start`.

- `{type:'uncommittedChanges'}` — the default, reviewing staged, unstaged, and untracked changes.
- `{type:'baseBranch',branch}` — pass `branch` to review changes against a base branch.
- `{type:'commit',sha,title?}` — pass `sha` (and an optional title) to review a commit.

In compatibility mode with a local shell, the bridge collects the selected Git diff locally and sends a `custom` review to Codex. A branch comparison covers committed changes from the merge base to HEAD. A commit review sends that commit's patch. An uncommitted review includes Git status and tracked changes. Untracked files appear by path only. The bridge limits this review text to 120,000 characters and flags truncation.

While the review runs, a **Codex is reviewing…** banner appears above the conversation. When Codex exits review mode, `snapshot.review.state` becomes `complete` and the panel renders the review report: this App Server version sends the report as Markdown text (kept as the summary, capped at 4,000 characters), so findings cards appear only when the server supplies structured findings (severity badge, title, body, and `path:line`, capped at 40). If the turn ends or fails without a review result, the review still settles to `complete` with an explanatory summary, and a grey notice is appended to the conversation. The latest live turn diff reported by Codex is also exposed as `snapshot.diff` (the tail is capped at 400,000 characters).

### Changes and review drawer

The **Changes** button in the header shows the current branch and the number of changed files. Open it to inspect the working tree:

- Staged, unstaged, and untracked paths, with the ahead/behind counts for the current branch.
- Filter by path and press Enter to open the first match. The arrows step through the results, including separate staged and unstaged entries for the same file. Filtering only changes the list. Bulk Git actions still apply to all files.
- Preview untracked text files as additions without staging them. Git previews are capped at 200,000 bytes and flag truncation.
- **Stage**, **Unstage**, **Stage all**, **Unstage all**, and **Revert** actions. Reverting an untracked file is rejected, because reverting only restores tracked files.
- Refresh reloads the file list and the selected diff. The panel also refreshes after a turn ends.

#### Comment on a diff

Open **Latest Codex changes** or select a file in **Changes**. Switch between unified and side-by-side views, wrap long lines, fold sections by clicking their headers, or mark the current revision as viewed. The panel remembers your layout and wrapping preferences.

Click a line number to quote it in the composer, or click **+** to write a comment. Press **⌘Enter** or **Ctrl+Enter** to save and **Esc** to cancel the edit. **Review comments** lets you edit, remove, or add comments to the draft individually or together. Each comment includes its source, path, line, and original excerpt. When a refreshed diff changes, earlier comments keep the original excerpt and show **Earlier version**.

Pending comments stay in memory for the current project and conversation while you switch panels. Add them to the draft before reloading the plugin. Codex receives them only when you send the message.

The drawer needs `capabilities.changes`, which requires a host shell; when the local shell is unavailable the panel explains that changes are disabled. The underlying host action is `changes`:

| Body | Result |
| --- | --- |
| `{op:'status'}` | `{status:{branch,ahead,behind,clean,staged,unstaged,untracked}}` |
| `{op:'diff',path,staged?}` | `{diff:{patch,truncated}}` |
| `{op:'diff',path,untracked:true,expected:{connectionId,threadId}}` | Local text preview as `{diff:{patch,truncated}}` |
| `{op:'stage'\|'unstage'\|'revert',path}` | `{ok:true}` |
| `{op:'stageAll'\|'unstageAll',paths?}` | `{ok:true}` |

The change actions use these error codes:

| Code | Meaning |
| --- | --- |
| `invalid_workspace` | The workspace is missing or not an absolute directory. |
| `invalid_path` | A path is absolute, empty, contains `..`, or is otherwise unsafe. |
| `invalid_action` | The requested change action is not one of the supported operations. |
| `invalid_request` | The body is malformed or a required field such as `path` is missing. |
| `not_tracked` | Revert was requested for a file that Git does not track. |
| `git_failed` | Git ran but exited with an error; the message carries the stderr detail. |
| `no_head` | The repository has no first commit yet, so unstaging is unavailable. |

### Worktrees

Git worktrees let Codex work on an isolated branch without disturbing your main checkout. The host action is `worktrees`:

- `act('worktrees',{op:'list'})` returns each worktree's path, branch, HEAD, and whether it is the current one.
- `act('worktrees',{op:'create',name})` creates a worktree at `<workspace>/.codex/worktrees/<name>` on a new branch `codex/<name>`. Names must match `[a-z0-9][a-z0-9._-]{0,40}`. On success the plugin adds `.codex/` to `.git/info/exclude` (idempotently), so worktrees never show up as untracked files in the main checkout.
- `act('worktrees',{op:'remove',path,force?})` removes a worktree that Git reports for this workspace. The main workspace cannot be removed; `force` removes a worktree with local changes. The usual targets are the worktrees created here.

`act('branches')` lists local branches with the current one marked, and the Worktrees panel uses these actions to create a worktree and remove the ones it created. Worktrees require `capabilities.changes` (a host shell).

### Workspaces

The workspace chip in the panel header opens workspace management. It shows the current SSH host and project directory and lists the saved host and workspace pairs with their execution mode and last-used time. Selecting another entry disconnects and reconnects to that workspace in its saved mode; removing an entry forgets it after a confirmation. **Add workspace** takes an SSH host alias and an absolute project directory, and **Browse…** walks the local file system to pick a directory; **Add and connect** saves the pair and opens a conversation in it. Switching is blocked while a turn is running.

### Slash commands

Type `/` at the start of the message to open the **Commands** palette above the composer. The list filters as you type; use the arrow keys to choose, Enter to run the selected command, and Esc to close. The commands available are reported by the current connection:

- `/compact` compresses the conversation context and reports completion as a notice.
- `/status` opens the **Session status** overlay with the signed-in account, 5-hour and weekly rate limits (shown as the percentage still available, `100 − used`), token and context usage, the session ID and model, the current policies, and the connected alias and workspace. Press Esc or click outside the overlay to close it.
- `/help` lists the available commands as a notice.
- `/new` starts a new conversation.
- `/review` starts a native code review of the uncommitted changes.

Only recognized commands are intercepted; other text, including unmatched `/` input, is sent to Codex as a normal message. Command results, completed compactions, fork confirmations, and completed reviews appear as grey notices in the conversation.

### History replay

On reconnect, or when you open a saved conversation, the panel replays its recent transcript automatically: messages, reasoning, tool calls (commands, patches, MCP calls, web searches, and subagent activity), images, and compaction notices. The replay is capped at the 160 most recent items; when more items exist, `snapshot.history.truncated` is true and the feed is known to be a partial replay. While a conversation is loading, the feed shows **Loading conversation history…** and then scrolls to the newest message; replayed items do not animate like live output.

Reconnecting after a temporary drop restores the locally saved transcript immediately. Opening another saved conversation reads that thread's recent items from the Codex host. The host reads history through paginated `thread/items/list` calls instead of `thread/read` with `includeTurns`, because a large `includeTurns` payload can exceed the 2 MB RPC frame limit and tear down the connection. If Codex does not implement `thread/items/list`, history replay starts empty instead of failing the connection.

### Input requests

Codex can ask for input in the middle of a turn. A pending request is exposed as `snapshot.inputRequest` and shown as a modal in the panel; only one request is active at a time (a new request cancels the previous one).

- `type:'toolInput'` — a `item/tool/requestUserInput` request with up to 8 questions. Each question has options, an optional free-form answer (`isOther`), and a secret flag (`isSecret`). The panel collects the answers and calls `act('answer',{id,answers})`, where `answers` maps a question id to a string or a list of strings.
- `type:'mcpElicitation'` — a `mcpServer/elicitation/request` from the MCP server named in `serverName`. The panel offers **Accept**, **Decline**, and **Cancel**, calling `act('answer',{id,action:'accept'|'decline'|'cancel',content?})`; `content` is passed through when accepting.

Unanswered requests are closed after 15 minutes: tool-input questions resolve with no answers, and an elicitation is declined. Ending the turn also cancels a pending request. Answers are validated and truncated on the host.

### Following a running turn

The progress bar shows elapsed time and the current operation. Pending approvals open automatically. Use **Review request** to jump back to the command. Groups of three or more consecutive successful tool calls collapse in the transcript. When Codex supplies a turn diff, expand **Latest Codex changes** to review the line counts and patch for each file. The Git drawer shows the working tree separately.

Switching to another DSH page keeps the queue running. Stopping the turn, a failed turn or a changed SSH connection pauses queued work. If you change chats, the sidebar shows a count beside chats with pending messages. Return to the original chat and resume when ready. Queued messages and attachments live in memory until the plugin reloads or DSH quits.

### Desktop notifications and settings

The gear button in the header opens **Settings**, which holds these display preferences:

- **Send shortcut** — **Enter to send** (Shift+Enter for a new line) or **Cmd/Ctrl+Enter to send**.
- **Follow-up default** — **Queue** or **Steer**. Steering is only used when the connected host advertises `capabilities.steer`; otherwise follow-ups stay queued.
- **Desktop notifications** alert you when Codex needs approval or input, or when work finishes while the window is hidden or another DSH page is open. Enabling this setting requests browser permission. If notifications are unavailable or denied, the option is disabled and explains why. A missing `Notification.permission` value is treated as not granted.

These preferences are kept in the panel's local settings (`dshcb:settings:v1`) and survive reconnects and restarts; they are display preferences only and do not change the host connection list.

### Desktop navigation

Native and compatibility modes no longer cap local tool calls at 32 per turn. Approval, sandbox and per-operation timeouts still apply. Restart the DSH host after the current task finishes to load the change.

The sidebar shows recent chats for the active host, workspace and execution mode. Pin a chat for quick access or open History to manage it. In narrow windows, use the sidebar button at the top left. Approval and sandbox controls sit below the composer.

Use Cmd on macOS or Ctrl on Windows with **/** to search keyboard shortcuts, **K** for commands and chats, **P** to insert a project file reference, **B** to toggle the sidebar, **N** for a new chat and **F** to find loaded messages. In search, Enter and Shift+Enter step through matches. Press ↑ in an empty composer to recall the previous prompt. Some shortcuts may be intercepted by the desktop host.

Press **Cmd+Option+A** or **Ctrl+Alt+A** to focus the pending approval. With the approval controls focused, Enter allows the request and Esc declines it. Enter in the composer keeps its usual behavior. Use **Cmd+Option+1–6** or **Ctrl+Alt+1–6** to open a recent chat when idle.

**Ctrl+Shift+G** opens changes alongside chat in wide windows. Click a diff line number to add the path, line number and code to your draft. Hover a message to copy its text or reuse a prompt. Code blocks have their own copy button.

### Browse and quote project files

Press **Cmd+Shift+E** on macOS or **Ctrl+Shift+E** on Windows to open the file tree. Select a file to preview it in a tab beside the chat. In file search, Enter inserts a path and Option+Enter or Alt+Enter previews the selected file. Local file links in replies and review findings also open the preview. **Open working file** in a Git diff shows the current file on disk, which can differ from the staged version.

File search accepts abbreviations and locations such as `host/bridge.js:42` and `src/app.ts#L12-L18`. Use **Cmd+L** or **Ctrl+L** to enter a line number in the preview. Click a line number and Shift-click a second one to select a range, or use **Shift+↑/↓** while the code has focus.

**Quote selection** appends the path, line numbers and source to the draft. **Mention file** inserts only a path. On narrow screens both actions return you to the composer. Send the draft when ready.

The read-only preview loads up to 1 MiB of UTF-8 text per file using the existing local workspace access rules. Opening a preview does not send file contents to Codex. After a turn the panel reloads the open file, keeping your reading position and clearing the selection if the text changed.

### Plan mode

When the server advertises both `plan` and `default` via `collaborationMode/list` and a model is selected, toggle Plan mode in the composer or with `/plan`. This local per-chat choice applies to the next turn. **Use this plan** returns to default mode and prepares an editable prompt. You decide when to send it. Approval and sandbox settings are unchanged.

### Connection recovery

If you see **The DSH connection was interrupted. Reconnecting…**, the panel keeps the last conversation visible and enables sending once it receives fresh state. The browser normally reconnects the event stream automatically. If the stream closes permanently, the plugin retries after 1.5 seconds and doubles the delay after each failure, up to 15 seconds. Switching pages and returning to the panel reuses the same stream.

When the SSH connection drops, the DSH host retries automatically. A yellow **Connection lost. Reconnecting…** banner shows the current attempt, the maximum number of attempts, and the delay before the next try, with **Retry now** to reconnect immediately and **Stop reconnecting** to disconnect. If every attempt fails, the banner turns red with **Reconnection failed** and offers a retry button. Reconnecting uses the same host and workspace and resumes the saved conversation, restoring the saved transcript immediately.

### History actions

Open **History**, hover over a conversation, and use the **More actions** (⋯) menu to rename it inline, fork it, archive or unarchive it, or delete it after a confirmation. A fork calls the host's `fork` action, which forks the current thread in Codex with turns excluded and makes the new conversation current. Archived conversations carry an **Archived** badge, and deletion cannot be undone. The conversation currently open cannot be deleted; open another one first. The list refreshes after each action, and the current conversation stays highlighted.

### MCP servers

The **MCP servers** section in the **History** drawer lists the MCP servers reported by Codex. Each entry shows a status dot (**Ready**, **Error**, or **Not connected**), the server name, its tool count, and authentication status when Codex reports one. Use **Refresh MCP servers** to query them again; the section shows loading, empty, and error states as appropriate.

### Capabilities

The host exposes `snapshot.capabilities` so the panel can enable the right controls:

| Field | Meaning |
| --- | --- |
| `projectFiles` | The connected host supports the local file tree and read-only previews. |
| `native` | Whether the current conversation uses native Codex tools (`exec_command` and `apply_patch`) instead of DSH dynamic tools. |
| `approvalPolicies` | Approval policies accepted for this connection: `untrusted`, `on-request`, and `never` in compatibility mode; only `never` in native mode. |
| `sandboxes` | Sandbox modes accepted for this connection: `read-only`, `workspace-write`, and `danger-full-access` in compatibility mode; `workspace-write` and `danger-full-access` (the cross-sandbox option) in native mode. |
| `slash` | Slash command IDs the connected host advertises: `compact`, `status`, `help`, `new`, `review`, and `goal`. |
| `steer` | Whether a running turn can be steered with `turn/steer`. |
| `changes` | Whether Git status, diffs, stage/unstage/revert, and worktree actions are available; this requires a connected workspace and a host shell. |

## Protocol compatibility

The bridge is verified against the App Server v2 protocol of Codex CLI **0.173.0** on a Linux VPS. Optional methods degrade gracefully on other versions: when Codex answers a request with JSON-RPC `-32601` (method not found), steering, reviews, goal updates, forking, and compaction report a specific `*_failed` error, and history replay starts empty instead of closing the connection.

These server-initiated requests are handled explicitly:

| Codex request | Panel handling |
| --- | --- |
| `item/commandExecution/requestApproval` | Declined at the App Server layer. Codex does not execute local commands itself here; DSH runs them inside its shell sandbox and shows its own approval card. |
| `item/fileChange/requestApproval` | Declined at the App Server layer for the same reason; DSH applies file changes itself and shows its own approval card. |
| `item/permissions/requestApproval` | Shown as an approval card in the conversation; auto-approved when **Auto-approve** is on. |
| `item/tool/requestUserInput` | Shown as a multi-question input dialog (`snapshot.inputRequest`, type `toolInput`). |
| `mcpServer/elicitation/request` | Shown as an accept/decline/cancel dialog (type `mcpElicitation`). |
| `account/chatgptAuthTokens/refresh` | Rejected with `auth_refresh_unsupported`: an SSH session uses the host's Codex account and cannot refresh desktop tokens. |
| `attestation/generate` | Rejected with `unsupported_request`: device attestation is not available over SSH. |
| Legacy `applyPatchApproval` / `execCommandApproval` | Declined, like the current per-item approval methods. |
| Any other unknown request | Rejected with `unsupported_request`; Codex receives a JSON-RPC error and the session continues. |

## Develop and verify

Use Node.js 24 and run `npm ci`, `npm run check`, and `npm test`. Build with `npm run bundle -- windows` or `npm run bundle -- macos`. Each archive is written to `dist/`.

The panel talks to the host through POST actions under `/api/dsh-codex-bridge/<action>`. A successful call returns `{ok:true,...}`; a failure returns `{code,detail}` with a stable error code. The actions added for these features are:

| Action | Request body | Result |
| --- | --- | --- |
| `send` | `{text,images?,files?}`; images are `{name,mime,dataUrl}` and files are `{name,text}` | `{images:[{id,name,mime,size,preview}]}` |
| `steer` | `{text}` | `{ok:true}`; the text is added to the running turn. |
| `review` | `{branch?}` or `{sha?,title?}` | `{ok:true}`; progress is in `snapshot.review`. |
| `goal` | `{action:'get'\|'set'\|'clear',objective?,status?,tokenBudget?}` | `{goal}` |
| `answer` | `{id,answers}` or `{id,action:'accept'\|'decline'\|'cancel',content?}` | `{ok:true}` |
| `changes` | `{op,path?,staged?,paths?}` (see the changes table above) | `{status}` / `{diff}` / `{ok:true}` |
| `worktrees` | `{op:'list'\|'create'\|'remove',name?,path?,force?}` | `{worktrees}` / `{path,branch}` / `{ok:true}` |
| `branches` | `{}` | `{branches:[{name,current}]}` |
| `fork` | `{threadId?}`; defaults to the current thread | updated snapshot |
| `mentions` | `{query,limit?}` | `{entries,plugins,partial}` |

To exercise a built archive in an isolated DSH profile, use the CLI entry point for DSH 0.2.1-rc.5 and the archive for your platform. This runs the deterministic package smoke test with a mock SSH peer. It exercises native and compatibility modes without a Codex account or VPS.

```sh
node scripts/smoke.mjs /path/to/dsh/lib/bin.js dist/dsh-codex-bridge-0.9.0-windows.tgz
```

The CI matrix runs checks, unit tests, and the installed-package smoke test on Windows and macOS, then uploads the matching archives.

MIT licensed.
