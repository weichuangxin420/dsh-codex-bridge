# DSH Codex Bridge

[简体中文](README.zh-CN.md)

Chat with a Codex App Server over SSH from DeepSeek Harness Desktop. Codex keeps the conversation on the SSH host. The DSH plugin runs registered workspace tools on your computer and reports their results to Codex.

## Requirements

- DSH Desktop 0.2.1-rc.5 on Windows or macOS and an OpenSSH client visible to DSH.
- A Linux or macOS SSH host with a signed-in Codex CLI on the non-interactive SSH PATH. The bridge uses App Server experimental dynamic tools.
- A sandbox-capable DSH shell to run local Git or project tests. Git, npm, and Maven must be visible to that shell when their corresponding tools are used.

## Prepare the SSH host

Install Codex on the SSH host with `npm install -g @openai/codex` and sign in with `codex login` or `codex login --device-auth`. Configure `codex-vps` as a Host alias in OpenSSH. Complete the first host-key check in your own terminal and load the key into your SSH agent if it needs a passphrase. Verify with `ssh -T -o BatchMode=yes -o StrictHostKeyChecking=yes codex-vps codex --version`.

The plugin starts `env CODEX_EXEC_SERVER_URL=none codex app-server --listen stdio://` over SSH. Use a Codex configuration without an overriding `environments.toml` execution environment. Keep model credentials in the Codex account on the SSH host. If that host uses an outbound proxy, expose its HTTPS proxy settings in the non-interactive launch path for `codex`.

## Install on Windows

Use OpenSSH Client in PowerShell to check `ssh -V` and `ssh codex-vps codex --version`. Your OpenSSH configuration is at `%USERPROFILE%\.ssh\config`. Extract the Windows `.tgz` with `tar -xzf <archive>`. In DSH Desktop, open **Plugins**, add the extracted `package` directory, then open **Codex** in the sidebar.

## Install on macOS

Use the system OpenSSH client and add the host to `~/.ssh/config`. Run `ssh codex-vps codex --version` in Terminal. Extract the macOS `.tgz` with `tar -xzf <archive>` and add its `package` directory in DSH Desktop's **Plugins** panel. Open **Codex** from the sidebar. The package is JavaScript and works with the DSH runtime for Apple silicon or Intel.

A source checkout works as a local plugin directory too. With a standalone DSH CLI, use `dsh plugin --profile web add <absolute-directory>`, then `dsh web`.

## Run a conversation

Enter the SSH alias and the absolute path of a project on **this computer**. Select **Connect**, then ask Codex to check Git status or read a file in the project. For tests, review the specific directory and command in DSH before confirming. **Stop turn** cancels local work and asks Codex to stop the turn. After disconnecting, reconnecting with the same project and host resumes the saved Codex thread. **New conversation** starts a new thread.

| Tool | Local behavior |
| --- | --- |
| `local_git_status` | Runs a fixed Git status command in the selected workspace. |
| `local_list_files` | Lists one directory with a bounded result. |
| `local_read_file` | Reads bounded UTF-8 text from one file. |
| `local_run_tests` | Runs the `npm-test` or `maven-test` preset after approval. The project provides its own dependencies. |

File tools check both the requested path and its resolved target. The package excludes common credential paths and supports bounded command outputs. Model-visible tool results, including file contents and command output, go to the Codex session. Git and test commands use the DSH sandbox. The SSH host receives your prompts, the registered tool interface, and the results of calls the plugin accepts.

The plugin stores the selected workspace, thread ID, recent conversation, and tool outcomes in its data directory under the DSH profile. An execution marker is saved before each tool runs. The bridge returns the recorded result on a repeated call and reports an unknown outcome if a recorded execution was interrupted before storing its result.

## Develop and package

Run `npm run check` and `npm test` with Node.js 24. Use `npm run bundle -- windows` or `npm run bundle -- macos` to build the install archive in `dist/`. Both archives use the same source. CI runs the checks and produces the matching archive on Windows and macOS.

The local integration uses DSH's Cordis Host and Client plugin APIs. Host code lives in `host/` and the panel in `client.js`. The core protocol and tool tests use a synthetic App Server and a temporary workspace.

MIT licensed.
