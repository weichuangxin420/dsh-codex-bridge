# DSH Codex Bridge

[简体中文](README.zh-CN.md)

Use Codex on an SSH host from the **Codex** panel in DeepSeek Harness Desktop. The SSH host runs the model session. DSH handles commands and file changes in a project directory on your computer.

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

Enter the SSH alias and an absolute local project path, then select **Connect**. New profiles start with **Use native Codex tools** selected. Try asking Codex to inspect a project file, apply a small patch, and run the project's tests.

- Native commands use `exec_command` through the local DSH sandbox with a 30-minute limit. Review the full command, working directory, and input access before approval. **Local terminal sessions** shows recent output and exit status and lets you stop a single process. When Codex requests input, you and Codex can send text to the approved process. The panel displays a plain-text log and sends input one line at a time.
- Native `apply_patch` uses DSH's workspace filesystem. Text reads and edits are limited to 64 KiB per file, and protected paths and links are excluded. The panel shows a proposed write with the before and after text, or a separate approval for creating a directory or deleting a file. A patch affecting several paths can leave already approved changes applied if a later operation is declined.
- **Stop turn** cancels pending approvals and the commands started by that turn and asks Codex to interrupt it. A running terminal can carry on while you send another message. It stays available for that host and workspace after SSH disconnects as long as DSH is running. On reconnection, inspect the original process in **Local terminal sessions** before retrying. If DSH restarts before recording a result, the conversation marks the result as unknown. The SSH host receives the text and tool results sent during the conversation.

The panel remembers recent host and workspace pairs so you can reconnect in one click. While connected you can switch the Codex model and reasoning effort, and follow the plan, reasoning stream, token usage, and account rate-limit windows. **History** shows conversations recorded by this bridge for the current SSH host, workspace, and execution mode. On upgrade, the previous active conversation is retained when available. The selected model, effort, and saved connections live in the local DSH profile.

Reconnecting to the same host and project resumes the saved thread in its original mode. To switch modes or enable tools added after that thread started, disconnect and select **New conversation**. Clear **Use native Codex tools** for compatibility mode. That mode uses the existing dynamic tools for Git status, listing files, reading text, running npm or Maven test presets, and running approved local commands. It only needs the App Server SSH connection.

## Develop and verify

Use Node.js 24 and run `npm ci`, `npm run check`, and `npm test`. Build with `npm run bundle -- windows` or `npm run bundle -- macos`. Each archive is written to `dist/`.

To exercise a built archive in an isolated DSH profile, use the CLI entry point for DSH 0.2.1-rc.5 and the archive for your platform. This runs the deterministic package smoke test with a mock SSH peer. It exercises native and compatibility modes without a Codex account or VPS.

```sh
node scripts/smoke.mjs /path/to/dsh/lib/bin.js dist/dsh-codex-bridge-0.4.0-windows.tgz
```

The CI matrix runs checks, unit tests, and the installed-package smoke test on Windows and macOS, then uploads the matching archives. The smoke test sends native pipe input, checks a loopback development server from a second turn, then reconnects to the same PTY and stops it. Set `BRIDGE_SMOKE_LONG=1` to also run the 185-second command probe.

MIT licensed.
