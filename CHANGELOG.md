# Changelog

## 0.11.0

- The ORAC session service exposes `steer(sessionId, texts)` and `state(sessionId)` (API version 2) so a running Codex turn can receive new user input mid-turn without waiting for it to finish.
- `steer` accepts several texts and forwards each one as its own input item, keeping DSH message boundaries.
- Older hosts can keep calling `steer` with a single string.

## 0.10.0

- ORAC can display remaining Codex quota, local reset times, the latest read time and host connection status. The host picker includes per-host balances.
- ORAC receives context usage for each Codex session and keeps the last reading when resuming the same thread and model.
- Refresh and reset checks reuse an existing connection for the bound host. Older responses cannot replace a newer reading.
- Forward complete turn diffs as display data to ORAC for per-file net counts. Truncated previews remain available in the standalone panel.
- Report the service API version, live connection count and catalog size to the ORAC diagnostics page.
- Run the test suite on Linux in addition to the macOS and Windows package checks.
