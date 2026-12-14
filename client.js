window.__ModuleLoader__.load({
  id: 'dsh-codex-bridge',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useLayoutEffect, useRef, useState } = React;
    const memo = (component, areEqual) => (typeof React.memo === 'function' ? React.memo(component, areEqual) : component);
    const panelId = 'dsh-codex-bridge';
    const route = 'api/dsh-codex-bridge/';
    const en = {
      navigation: 'Toggle sidebar', projects: 'Projects', pinnedChats: 'Pinned', recentChats: 'Recent',
      pinChat: 'Pin chat', unpinChat: 'Unpin chat', quickOpen: 'Search chats and commands',
      keyboardShortcuts: 'Keyboard shortcuts', shortcutSearch: 'Search actions or keys',
      previousPrompt: 'Recall last prompt in an empty composer', lineBreak: 'Insert a new line',
      focusedApproval: 'With approval controls focused', pinToggle: 'Pin or unpin chat',
      openRecent: 'Open recent chat', notificationFailed: 'Codex could not finish the turn',
      fileTree: 'File tree', openFile: 'Preview file', closeFile: 'Close file', goToLine: 'Go to line',
      sourceFiles: 'Files', addFileRef: 'Mention file', insertLines: 'Quote selection', openSource: 'Open working file',
      previewTip: 'Click a line number to select it. Shift-click another to select a range.',
      previewFailed: 'Could not open this workspace entry.', previewBinary: 'Only UTF-8 text files can be previewed.',
      previewClipped: 'Showing the first 1 MiB of the file.', folderEmpty: 'This folder is empty.',
      fileEmpty: 'This file is empty.', loadMore: 'Show more', noLine: 'Line outside this preview',
      fileSearchPreview: 'Enter to mention · Alt+Enter to preview', findInFile: 'Find in file',
      lineNumber: 'Line {line}', selectionLong: 'Select fewer lines to fit the draft.',
      sourceUpdated: 'The working file changed. Select lines again to quote the latest version.',
      nothingFound: 'No matches', findChat: 'Find in this chat', olderMatch: 'Previous match',
      newerMatch: 'Next match', jumpLatest: 'Jump to latest', copyText: 'Copy message', copyCode: 'Copy code',
      copiedText: 'Copied', failedCopy: 'Could not copy', usePrompt: 'Reuse in composer',
      planMode: 'Plan mode', commandPlan: 'Toggle plan mode', proposed: 'Proposed plan',
      implement: 'Use this plan', implementDraft: 'Implement the proposed plan above.',
      addLine: 'Add line to prompt', lineBefore: 'before', lineAfter: 'after', readyTitle: 'What should we work on?',
      projectFiles: 'Search project files', trackChanges: 'Review changes', commentDraft: 'Review this line',
      fileSearchFailed: 'Could not list project files.', fileSearchHelp: 'Enter inserts a reference into your draft',
      panel: 'VPS Codex', cloud: 'SSH host', workspace: 'Local workspace', connect: 'Connect',
      newThread: 'New conversation', newChat: 'New chat', disconnect: 'Disconnect', disconnected: 'Disconnected',
      connecting: 'Connecting', connected: 'Connected', loading: 'Loading…',
      setup: 'Connect to VPS Codex', setupHelp: 'Choose a host from your OpenSSH configuration and a project folder on this computer.',
      empty: 'Start with the project',
      emptyHelp: 'Ask Codex to inspect the project or propose a command to run on this computer.',
      placeholder: 'Ask Codex anything. Type @ to use plugins or mention files.', send: 'Send', stop: 'Stop turn', you: 'You',
      run: 'Run on this computer', deny: 'Decline', output: 'Tool output',
      waiting: 'Awaiting approval', queued: 'Preparing', running: 'Running locally', completed: 'Completed',
      failed: 'Failed', declined: 'Declined', stopped: 'Stopped', truncated: 'Output shortened',
      stdout: 'Output', stderr: 'Errors', exit: 'Exit code',
      git: 'Git status', list: 'List files', read: 'Read file', test: 'Run tests', command: 'Run command',
      web: 'Web search', applyPatch: 'Apply patch', searchQuery: 'Search query',
      webSearchHint: 'Results go into the model context; Codex does not return the raw results to the client.',
      commandText: 'Command', workdir: 'Working directory', timeLimit: 'Requested time limit', effectiveTimeLimit: 'Effective time limit', seconds: 's',
      commandTimedOut: 'Timed out', commandCanceled: 'Canceled',
      liveOutput: 'Live command output', commandNeedsNewThread: 'To use local commands, choose Disconnect, then New conversation.',
      nativeMode: 'Use native Codex tools', nativeActive: 'Native Codex tools', native_new_conversation: 'Choose New conversation to change the execution mode.',
      native_unavailable: 'Native desktop execution is unavailable.', fileWrite: 'Write file', fileRemove: 'Delete file', directoryCreate: 'Create directory',
      before: 'Before', after: 'After', applyChange: 'Apply on this computer',
      streamError: 'The DSH connection was interrupted. Reconnecting…',
      invalid_ssh_alias: 'Enter an SSH host alias from your OpenSSH configuration.',
      invalid_workspace: 'Enter an absolute project directory on this computer.',
      sandbox_unavailable: 'This DSH profile needs a sandbox-capable shell to run commands.',
      approval_expired: 'This request has already been resolved.',
      outcome_unknown: 'This call already started. Check the previous result before retrying.',
      expired: 'The approval request expired.', denied: 'The command was declined.',
      canceled: 'The turn was stopped.', operation_failed: 'The operation could not complete.',
      invalid_model: 'Choose a model from the Codex catalog.', invalid_effort: 'Choose an effort level this model supports.',
      not_connected: 'Connect to Codex first.', turn_busy: 'Wait for the current turn or stop it first.',
      model: 'Model', effort: 'Reasoning', selectModel: 'Choose a model', noModels: 'Models unavailable',
      history: 'History', searchHistory: 'Search conversations', noHistory: 'No saved conversations yet.',
      savedConnections: 'Saved connections', forgetConnection: 'Forget connection', refresh: 'Refresh',
      plan: 'Plan', reasoning: 'Reasoning', thinking: 'Thinking…', close: 'Close',
      tokens: 'Tokens', cached: 'cached', context: 'Context', usage: 'Token usage',
      limitPrimary: '5h left', limitSecondary: 'Weekly left', noUsage: 'No usage yet',
      resume: 'Open conversation', currentConversation: 'Current conversation', started: 'started', youSuffix: '',
      modelChip: 'Model and effort', modelMenu: 'Model and reasoning effort',
      followUpMode: 'Follow-up mode',
      followUpQueueHelp: 'Follow-ups wait until this turn finishes.',
      followUpSteerHelp: 'Follow-ups join the running turn and steer it immediately.',
      followUpIdleHelp: 'Follow-up mode applies while Codex is running.',
      queueTitle: 'Queued messages', queuedChip: 'Queued', queuedAfterInterrupt: 'After interrupt',
      queuedCancel: 'Remove queued message', imagesOnly: 'Images only',
      pauseQueue: 'Pause queue', resumeQueue: 'Resume queue', editQueued: 'Edit queued message',
      prioritize: 'Move up', steerNow: 'Steer now', sendingQueued: 'Sending follow-up…',
      pausedQueue: 'Queue paused', queueCheck: 'Check the conversation before resuming.',
      progressWorking: 'Working', progressReview: 'Review request', runningActions: 'Running tools',
      followQueueLabel: 'Queue', followSteerLabel: 'Steer', activityLog: 'Completed actions',
      attentionBody: 'Open Codex to review the request.', elapsedTime: 'Elapsed time',
      recentPatch: 'Latest Codex changes', patchFiles: 'Files', patchPreview: 'Preview changes',
      addReviewNote: 'Comment on line', reviewNotes: 'Review comments', notePlaceholder: 'What should Codex change here?',
      saveReviewNote: 'Save comment', editReviewNote: 'Edit comment', removeReviewNote: 'Remove comment',
      noteToDraft: 'Add to draft', notesToDraft: 'Add all to draft', noteLong: 'These comments exceed the remaining draft space.',
      notesHelp: 'Check the comments, then add them to the composer. Nothing is sent until you send the message.',
      notesPrompt: 'Please address these review comments.', earlierRevision: 'Earlier version', finishNote: 'Save or cancel the open edits first.',
      viewed: 'Viewed', markViewed: 'Mark as viewed', unmarkViewed: 'Mark as unread', wrapDiff: 'Wrap lines',
      splitDiff: 'Side by side', unifiedDiff: 'Unified', collapseHunk: 'Collapse section', expandHunk: 'Expand section',
      diffLimit: 'Showing {count} of {total} lines', notesAttached: 'Comments in this file', missingFile: 'This file is no longer in this group.',
      mentionTitle: 'Mention a file or plugin', mentionFiles: 'Files and directories',
      mentionPlugins: 'Plugins', mentionLoading: 'Searching workspace…',
      mentionEmpty: 'No matching files or plugins.',
      mentionFailed: 'Could not load suggestions. Keep typing or send anyway.',
      mentionHint: 'Up/down to choose · Enter to insert · Esc to close',
      workspaces: 'Workspaces', currentWorkspace: 'Current workspace',
      savedWorkspaces: 'Saved workspaces', switchWorkspace: 'Switch…',
      disconnectWorkspace: 'Disconnect', removeWorkspace: 'Remove workspace',
      removeWorkspaceConfirm: 'Remove this workspace?',
      removeWorkspaceBody: 'Remove {workspace} ({alias}) from saved workspaces?',
      addWorkspace: 'Add workspace', addAndConnect: 'Add and connect', browse: 'Browse…',
      selectFolder: 'Select this folder', parentFolder: 'Parent folder',
      loadingDirectories: 'Loading folders…', noWorkspaces: 'No saved workspaces yet.',
      noCurrentWorkspace: 'Not connected to a workspace.',
      hostAlias: 'Host alias', workspacePath: 'Workspace path',
      workspacePathHelp: 'Enter an absolute path on this computer.',
      nativeWorkspace: 'Native', switchBusy: 'Wait for the current turn to finish before switching workspaces.',
      invalidWorkspacePath: 'Enter an absolute workspace path.', aliasRequired: 'Enter an SSH host alias.',
      switchWorkspaceFailed: 'Could not switch workspace. Check the connection error.',
      workspaceSwitched: 'Switched to {workspace}.', workspaceDisconnected: 'Disconnected.',
      workspaceAdded: 'Workspace {workspace} added.', workspaceRemoved: 'Removed workspace {workspace}.',
      workspaceLastUsed: 'Last used {time}',
      queueFailed: 'Queued message could not be sent; it is back in the composer.',
      noFolders: 'No subfolders here.',
      suggestInspect: 'Inspect this project', suggestExplain: 'Explain the code structure', suggestTests: 'Run the tests',
      reconnecting: 'Reconnecting…', reconnectLost: 'Connection lost. Reconnecting…',
      reconnectDetail: '(attempt {attempt}/{max}, {seconds}s)',
      reconnectFailed: 'Reconnection failed',
      reconnectFailedBody: 'DSH could not reach the Codex host. Retry now, or disconnect to change the host.',
      retryNow: 'Retry now', stopReconnect: 'Stop reconnecting',
      probe: 'Test connection', probing: 'Testing connection…', probeFailed: 'Connection test failed',
      probeVersion: 'codex', probeLoggedIn: 'signed in', probeLoggedOut: 'not signed in',
      probeSshFailed: 'SSH check failed', probeHint: 'Check the SSH host alias and your OpenSSH configuration.',
      approvalPolicy: 'Approval', sandboxPolicy: 'Sandbox', policyApplying: 'Applying…',
      policyUntrusted: 'Untrusted', policyOnRequest: 'On request', policyNever: 'Never',
      approvalAskLocal: 'Ask before running local commands', approvalAuto: 'Auto-approve everything',
      sandboxReadOnly: 'Read only', sandboxWorkspaceWrite: 'Workspace write', sandboxDangerFullAccess: 'Full access (cross-sandbox)',
      approvalNativeLocked: 'Native mode delegates tool approvals to DSH.',
      dangerConfirmTitle: 'Allow cross-sandbox access?',
      dangerConfirmBody: 'Codex runs with full disk access for this conversation: in compatibility mode it relaxes its own sandbox policy, and in native mode the local commands DSH executes can reach paths outside the project directory. Only enable it for hosts and workspaces you fully trust. Continue?',
      confirm: 'Allow', cancel: 'Cancel', policySaved: 'Policy updated',
      attachImage: 'Attach image', image: 'Image', imageRemove: 'Remove image',
      imageTooLarge: 'Each image must be 4 MB or smaller (10 MB total).',
      imageInvalid: 'Only image files can be attached.', imageLimit: 'You can attach up to 4 images.',
      imageOnlyHint: 'Add an image or type a message.', dropImage: 'Drop images to attach',
      commands: 'Commands', commandHint: 'Type / for commands',
      commandCompact: 'Compact the conversation context', commandStatus: 'Show session status',
      commandHelp: 'List available commands', commandNew: 'Start a new conversation',
      commandReview: 'Review code changes', commandNone: 'No commands available.',
      commandUnknown: 'Unknown command', commandFailed: 'The command failed.',
      helpTitle: 'Available commands',
      statusTitle: 'Session status', statusAccount: 'Account', statusPlan: 'Plan',
      statusSession: 'Conversation', statusPolicy: 'Policy', statusConnection: 'Connection',
      statusUsage: 'Usage', statusThread: 'Thread', statusNoAccount: 'Not signed in',
      statusUnavailable: 'Unavailable', statusModel: 'Model', statusContext: 'Context',
      statusTokens: 'Tokens', statusLimits: 'Rate limits',
      moreActions: 'More actions', rename: 'Rename', renamePrompt: 'Conversation name', save: 'Save',
      forkThread: 'Fork conversation', archiveThread: 'Archive', unarchiveThread: 'Unarchive',
      deleteThread: 'Delete', deleteTitle: 'Delete this conversation?',
      deleteBody: 'This removes the conversation from this bridge. It cannot be undone.',
      deleteConfirm: 'Delete', archived: 'Archived',
      mcpServers: 'MCP servers', mcpRefresh: 'Refresh MCP servers',
      mcpEmpty: 'No MCP servers are configured for this session.',
      mcpNotLoaded: 'MCP status has not been loaded yet.',
      mcpLoading: 'Checking MCP servers…', mcpFailed: 'MCP servers could not be loaded.',
      mcpReady: 'Ready', mcpError: 'Error', mcpDisconnected: 'Not connected',
      mcpTools: '{count} tools', mcpAuth: 'Auth: {status}',
      probe_failed: 'The connection test failed.', image_too_large: 'The image is too large (max 4 MB per image).',
      image_invalid: 'One of the attached files is not a valid image.', invalid_input: 'Check the message and attachments.',
      compact_failed: 'The conversation could not be compacted.', fork_failed: 'The conversation could not be forked.',
      archive_failed: 'The conversation could not be archived.', rename_failed: 'The conversation could not be renamed.',
      delete_failed: 'The conversation could not be deleted.', mcp_failed: 'MCP servers could not be refreshed.',
      approval_unsupported: 'This connection does not support approval policies.',
      invalid_policy: 'Choose a supported approval policy.', invalid_sandbox: 'Choose a supported sandbox.',
      invalid_directory: 'Choose a readable absolute directory.', directory_unreadable: 'That directory cannot be read.',
      review_failed: 'The review request failed.',
      probe_unavailable: 'Connection probing is unavailable in this DSH profile.',
      reconnect_failed: 'The connection to the Codex host could not be restored.',
      already_connected: 'The host is already connected.', codex_error: 'Codex reported an error.',
      connect_failed: 'Could not connect to the Codex host.', inactive_turn: 'That turn is no longer active.',
      invalid_arguments: 'The request arguments are invalid.', invalid_command: 'That command is not allowed.',
      invalid_command_directory: 'The command working directory is invalid.',
      invalid_command_timeout: 'The command timeout is invalid.', invalid_message: 'The message is invalid.',
      invalid_native_port: 'The native tool port is invalid or unavailable.', invalid_path: 'The path is invalid.',
      invalid_request: 'The request is invalid.', invalid_rpc: 'The host RPC request is invalid.',
      invalid_test_directory: 'The test directory is invalid.', invalid_text: 'The text is invalid.',
      invalid_thread: 'That conversation is no longer available.', invalid_transport: 'The requested transport is not supported.',
      invalid_turn: 'That turn is no longer available.',
      native_ssh_config_failed: 'Could not prepare the SSH connection for native mode.',
      native_ssh_forward_conflict: 'The native SSH port is already in use.',
      native_ssh_forward_failed: 'Could not forward the native SSH port.',
      rpc_backpressure: 'The Codex host is busy; try again shortly.',
      rpc_frame_too_large: 'The Codex host returned too much data.', rpc_timeout: 'The Codex host did not respond in time.',
      shutdown_failed: 'The connection could not be shut down cleanly.',
      ssh_disconnected: 'The SSH connection was closed.', ssh_failed: 'The SSH connection could not be established.',
      state_invalid: 'The saved connection state is invalid.', storage_failed: 'The connection state could not be saved.',
      tool_limit: 'Too many tools were requested at once.', unavailable: 'The Codex host is unavailable.',
      unknown_test_preset: 'The test preset is unknown.', unknown_tool: 'That tool is not available.',
      unsupported_request: 'The Codex host does not support this request.',
      autoApprove: 'Auto-approve local commands', autoApproveShort: 'Auto-approve',
      autoApproveHelp: 'Run local commands without asking in every connection of this DSH profile. Only enable it for hosts and workspaces you fully trust.',
      autoApproveConfirmTitle: 'Auto-approve every local command?',
      autoApproveConfirmBody: 'Codex will run local commands without asking in every connection of this DSH profile, including writing or deleting files and network operations. Only enable it for hosts and workspaces you fully trust.',
      autoApproveEnable: 'Enable auto-approve', autoApproveOn: 'Auto-approve on', autoApproveOff: 'Auto-approve off',
      autoApproveSavedOn: 'Auto-approve enabled', autoApproveSavedOff: 'Auto-approve disabled',
      autoApproved: 'Auto-approved', allow: 'Allow',
      codexThinking: 'Codex is thinking…', thinkingFor: 'Thought for {seconds}s',
      historyLoading: 'Loading conversation history…',
      noticeCompaction: 'Compacting context…',
      noticeCompacted: 'Context compacted',
      noticeReview: 'Review', noticeSteer: 'Steered the running turn', noticeForked: 'Conversation forked',
      noticeCodexWarning: 'Warning:',
      noticeReasoningHidden: 'Model thought for ~{tokens} reasoning tokens, but this Codex build does not stream a reasoning summary.',
      reviewRunning: 'Codex is reviewing…',
      reviewTarget: 'Review scope', reviewWork: 'Uncommitted changes', reviewBase: 'Compare with a base branch',
      reviewCommit: 'Single commit', reviewStart: 'Start review', reviewRef: 'Base branch', reviewSha: 'Commit SHA',
      reviewDesktop: 'Codex receives the local Git status and tracked changes. Untracked files are listed by path only.',
      reviewSelected: 'Codex receives only the Git diff for this selection from the local project.',
      reviewRange: 'Compare committed changes from the merge base to HEAD.',
      reviewInvalid: 'Enter a branch name or a commit SHA with 4–64 hexadecimal characters.',
      reviewComplete: 'Code review complete',
      reviewFindings: '{count} findings',
      reviewNoFindings: 'No issues found.',
      reviewFinding: 'Finding',
      generatedImage: 'Generated image',
      generating: 'Generating…',
      agentsCount: '{count} agents',
      settings: 'Settings',
      settingsSendShortcut: 'Send shortcut',
      settingsSendHelp: 'Choose how Enter sends a message.',
      settingsSendEnter: 'Enter to send',
      settingsSendCmdEnter: 'Cmd/Ctrl+Enter to send',
      settingsFollowUp: 'Follow-up default',
      settingsFollowUpHelp: 'The mode used while Codex is running.',
      settingsFollowUpQueue: 'Queue',
      settingsFollowUpSteer: 'Steer',
      settingsNotifications: 'Desktop notifications',
      settingsNotificationsHelp: 'Notify me when work finishes or Codex needs my input while I’m away from the panel.',
      settingsNotificationsUnsupported: 'Desktop notifications are not available here.',
      settingsNotificationsDenied: 'Notifications are blocked. Allow them in the browser settings to use this.',
      notificationTitle: 'Codex finished',
      notificationBody: 'The turn finished.',
      attachFile: 'Attach a file',
      fileRemove: 'Remove file',
      fileTooLarge: 'Each text file must be 256 KB or smaller.',
      fileLimit: 'You can attach up to 5 text files.',
      fileTotal: 'Text attachments must total 1 MB or smaller.',
      fileUnsupported: 'Binary files are not supported yet.',
      filesOnly: 'Files',
      goalChip: 'Goal',
      goalTitle: 'Active goal',
      goalObjective: 'Objective',
      goalStatus: 'Status',
      goalTokens: 'Tokens',
      goalClear: 'Clear goal',
      goalCleared: 'Goal cleared.',
      goalStatusActive: 'Active',
      goalStatusPaused: 'Paused',
      goalStatusBlocked: 'Blocked',
      goalStatusUsageLimited: 'Usage limited',
      goalStatusBudgetLimited: 'Budget limited',
      goalStatusComplete: 'Complete',
      goalEdit: 'Edit goal', goalSave: 'Save goal', goalRefresh: 'Refresh goal', goalSaved: 'Goal saved.',
      goalObjectiveRequired: 'Describe the goal first.', goalObjectiveTooLong: 'Keep the goal under 4,000 characters.',
      goalBudget: 'Token budget', goalBudgetInvalid: 'Token budget must be a positive number.',
      goalBudgetPlaceholder: 'Optional', goalTime: 'Time used', goalNone: 'No goal set for this conversation yet.',
      commandGoal: 'Edit the conversation goal',
      forkNotice: 'Forked this conversation.', panelMenu: 'Panel menu',
      changesTitle: 'Changes', changesRefresh: 'Refresh changes', changesEmpty: 'No local changes.',
      changesClean: 'Working tree clean', changesStaged: 'Staged', changesUnstaged: 'Unstaged',
      changesUntracked: 'Untracked', changesStageAll: 'Stage all', changesUnstageAll: 'Unstage all',
      changesDiff: 'Diff', changesDiffEmpty: 'No diff for this file.',
      filterChanges: 'Filter paths', noChangesMatch: 'No matching paths.', previousChange: 'Previous change', nextChange: 'Next change',
      changesTruncated: 'The diff is truncated.', changesSelect: 'Select a file to see its diff.',
      changesLoadFailed: 'Could not load local changes.', changesAhead: '{count} ahead', changesBehind: '{count} behind',
      changesUnavailable: 'Local changes are unavailable for this connection.',
      changesUnavailableHint: 'Connect a local workspace with shell access to use the Changes panel.',
      stage: 'Stage', unstage: 'Unstage', revert: 'Revert',
      revertTitle: 'Revert this file?', revertBody: 'Discard all local changes to {path}? This cannot be undone.',
      revertConfirm: 'Revert file',
      no_head: 'The repository has no commits yet.', not_tracked: 'This file is not tracked by git.',
      invalid_name: 'Choose a shorter name with letters, digits, dots, dashes, and underscores.',
      worktree_not_found: 'That worktree is no longer registered.',
      shell_failed: 'The local shell could not run the command.',
      shell_unavailable: 'The local shell is unavailable in this profile.',
      invalid_action: 'Choose a supported action.',
      auth_refresh_unsupported: 'This desktop uses the SSH host account; ChatGPT tokens cannot be refreshed here.',
      git_failed: 'The git command failed.', changes_failed: 'The change action failed.',
      changes_unavailable: 'Local changes are unavailable.', branches_failed: 'Branches could not be loaded.',
      worktrees_unavailable: 'Worktrees are unavailable.', worktree_failed: 'The worktree action failed.',
      question_expired: 'This question has already been answered.',
      worktreesTitle: 'Worktrees', worktreesRefresh: 'Refresh worktrees', worktreeCreate: 'Create worktree',
      worktreeName: 'Worktree name', worktreeNameHint: 'Lowercase letters, digits, dots, dashes, underscores; up to 41 characters.',
      worktreeNameInvalid: 'Use a valid worktree name.', worktreeEmpty: 'No worktrees yet.',
      worktreeCurrent: 'Current', worktreeRemove: 'Remove', worktreeRemoveTitle: 'Remove this worktree?',
      worktreeRemoveBody: 'Remove the worktree at {path}? Uncommitted changes in it may be lost.',
      worktreeRemoveConfirm: 'Remove worktree', worktreeConnectTitle: 'Connect in the new worktree?',
      worktreeConnectBody: 'Created {path}. Disconnect this panel and connect in the new worktree?',
      worktreeConnectAction: 'Connect there', worktreeConnected: 'Switched to {path}.',
      worktreeBranches: 'Branches', worktreeBranchCurrent: 'current',
      worktreePath: 'Path', worktreeBranch: 'Branch', worktreeHead: 'HEAD',
      inputRequestTitle: 'Codex needs input', inputRequestHelp: 'Answer the questions to continue this turn.',
      inputSubmit: 'Submit answers', inputOther: 'Other', inputAnswer: 'Your answer', inputSecret: 'Secret answer',
      inputFailed: 'The answer could not be sent.',
      mcpElicitationTitle: 'MCP server request', mcpElicitationHelp: '{server} is requesting input.',
      mcpAccept: 'Accept', mcpDecline: 'Decline',
      mentionSkills: 'Skills',
      mentionApps: 'Apps',
      mentionBranches: 'Branches',
      file_invalid: 'One of the attached files is missing its name or text.',
      file_too_large: 'Text attachments are too large (max 256 KB each, 1 MB total).',
      steer_failed: 'The message could not be added to the running turn.',
      goal_failed: 'The goal could not be updated.',
      not_running: 'Codex is not working on a turn right now.',
    };
    const zh = {
      navigation: '切换侧栏', projects: '项目', pinnedChats: '已置顶', recentChats: '最近会话',
      pinChat: '置顶会话', unpinChat: '取消置顶', quickOpen: '搜索会话和命令',
      keyboardShortcuts: '键盘快捷键', shortcutSearch: '搜索操作或按键',
      previousPrompt: '空输入框恢复上一条提问', lineBreak: '输入换行',
      focusedApproval: '审批操作区获得焦点时', pinToggle: '置顶或取消置顶会话',
      openRecent: '打开最近会话', notificationFailed: 'Codex 本轮执行失败',
      fileTree: '文件树', openFile: '预览文件', closeFile: '关闭文件', goToLine: '跳转到行',
      sourceFiles: '文件', addFileRef: '引用文件', insertLines: '引用选中行', openSource: '打开工作区文件',
      previewTip: '点击行号选中一行，按住 Shift 再点另一行可连续选择。',
      previewFailed: '无法打开该工作区条目。', previewBinary: '仅支持预览 UTF-8 文本文件。',
      previewClipped: '仅显示文件开头的 1 MiB。', folderEmpty: '此文件夹为空。',
      fileEmpty: '此文件为空。', loadMore: '显示更多', noLine: '行号超出预览范围',
      fileSearchPreview: 'Enter 引用 · Alt+Enter 预览文件', findInFile: '在文件中查找',
      lineNumber: '第 {line} 行', selectionLong: '所选内容超出草稿长度，请减少选中行数。',
      sourceUpdated: '工作区文件已更新，请重新选择要引用的行。',
      nothingFound: '没有匹配结果', findChat: '在会话中查找', olderMatch: '上一个匹配项',
      newerMatch: '下一个匹配项', jumpLatest: '回到最新消息', copyText: '复制消息', copyCode: '复制代码',
      copiedText: '已复制', failedCopy: '复制失败', usePrompt: '放回输入框',
      planMode: '计划模式', commandPlan: '切换计划模式', proposed: '建议计划',
      implement: '按计划实施', implementDraft: '请按上面的计划实施。',
      addLine: '引用到输入框', lineBefore: '修改前', lineAfter: '修改后', readyTitle: '今天想做什么？',
      projectFiles: '搜索项目文件', trackChanges: '审查改动', commentDraft: '请检查这一行',
      fileSearchFailed: '无法读取项目文件列表', fileSearchHelp: '按回车将引用插入草稿',
      panel: 'VPS Codex', cloud: 'SSH 主机', workspace: '本地工作区', connect: '连接',
      newThread: '新会话', newChat: '新对话', disconnect: '断开', disconnected: '未连接', connecting: '连接中',
      connected: '已连接', loading: '正在加载…', setup: '连接 VPS Codex',
      setupHelp: '输入 OpenSSH 配置中的主机别名，并指定本机的项目目录。',
      empty: '从当前项目开始', emptyHelp: '可以让 Codex 查看项目，或提出要在本机运行的命令。',
      placeholder: '向 Codex 提出任何问题。输入 @ 使用插件或提及文件', send: '发送', stop: '停止本轮', you: '你',
      run: '在本机运行', deny: '拒绝', output: '工具输出',
      waiting: '等待审批', queued: '准备中', running: '在本机运行', completed: '已完成',
      failed: '失败', declined: '已拒绝', stopped: '已停止', truncated: '输出已截断',
      stdout: '标准输出', stderr: '错误输出', exit: '退出码',
      git: 'Git 状态', list: '列出文件', read: '读取文件', test: '运行测试', command: '运行命令',
      web: '联网搜索', applyPatch: '应用补丁', searchQuery: '搜索词',
      webSearchHint: '搜索结果会直接进入模型上下文，Codex 协议不回传原始结果。',
      commandText: '命令', workdir: '工作目录', timeLimit: '请求时限', effectiveTimeLimit: '实际时限', seconds: '秒',
      commandTimedOut: '运行超时', commandCanceled: '已取消',
      liveOutput: '实时命令输出', commandNeedsNewThread: '要使用本机命令，请先点「断开」，再点「新会话」。',
      nativeMode: '启用 Codex 原生工具', nativeActive: 'Codex 原生工具', native_new_conversation: '请点「新会话」切换执行模式。',
      native_unavailable: '当前无法使用本机原生工具。', fileWrite: '写入文件', fileRemove: '删除文件', directoryCreate: '创建目录',
      before: '修改前', after: '修改后', applyChange: '在本机应用',
      streamError: '与 DSH 的连接中断，正在重连…',
      invalid_ssh_alias: '请输入 OpenSSH 配置中的主机别名。',
      invalid_workspace: '请输入本机项目目录的绝对路径。',
      sandbox_unavailable: '当前 DSH profile 需要启用支持沙箱的本地 Shell。',
      approval_expired: '这条审批请求已经处理。',
      outcome_unknown: '这次调用已开始，请先核对上次结果。',
      expired: '审批已超时。', denied: '命令已被拒绝。',
      canceled: '本轮已停止。', operation_failed: '操作未能完成。',
      invalid_model: '请从 Codex 模型列表中选择。', invalid_effort: '请选择该模型支持的推理档位。',
      not_connected: '请先连接 Codex。', turn_busy: '请等当前回合结束，或先停止它。',
      model: '模型', effort: '推理', selectModel: '选择模型', noModels: '模型列表不可用',
      history: '历史会话', searchHistory: '搜索会话', noHistory: '还没有已保存的会话。',
      savedConnections: '已保存的连接', forgetConnection: '忘记此连接', refresh: '刷新',
      plan: '计划', reasoning: '思考过程', thinking: '思考中…', close: '关闭',
      tokens: 'Token', cached: '缓存', context: '上下文', usage: 'Token 用量',
      limitPrimary: '5 小时剩余', limitSecondary: '本周剩余', noUsage: '暂无用量',
      resume: '打开会话', currentConversation: '当前会话', started: '开始于', youSuffix: '',
      modelChip: '模型与推理档', modelMenu: '模型与推理档',
      followUpMode: '跟进方式',
      followUpQueueHelp: '跟进消息会等本轮结束后发送。',
      followUpSteerHelp: '跟进消息会立即加入当前回合并引导它继续。',
      followUpIdleHelp: '仅在 Codex 运行中生效：排队或立即引导。',
      queueTitle: '排队消息', queuedChip: '排队中', queuedAfterInterrupt: '打断后发送',
      queuedCancel: '取消排队', imagesOnly: '仅图片',
      pauseQueue: '暂停队列', resumeQueue: '继续发送', editQueued: '编辑排队消息',
      prioritize: '上移', steerNow: '立即引导', sendingQueued: '正在发送追问…',
      pausedQueue: '队列已暂停', queueCheck: '请先核对会话记录，再决定是否继续发送。',
      progressWorking: '处理中', progressReview: '查看审批', runningActions: '运行工具',
      followQueueLabel: '排队', followSteerLabel: '引导', activityLog: '已完成的操作',
      attentionBody: '打开 Codex 查看待处理请求。', elapsedTime: '已用时间',
      recentPatch: '最近的 Codex 改动', patchFiles: '文件', patchPreview: '预览改动',
      addReviewNote: '添加行内评论', reviewNotes: '审查意见', notePlaceholder: '希望 Codex 在这里改什么？',
      saveReviewNote: '保存评论', editReviewNote: '编辑评论', removeReviewNote: '移除评论',
      noteToDraft: '加入草稿', notesToDraft: '全部加入草稿', noteLong: '草稿剩余空间不足，请缩短内容或分批添加。',
      notesHelp: '核对意见后加入输入框。只有手动发送消息，Codex 才会收到这些意见。',
      notesPrompt: '请根据以下审查意见调整代码。', earlierRevision: '较早版本', finishNote: '请先保存或取消正在编辑的评论。',
      viewed: '已查看', markViewed: '标为已查看', unmarkViewed: '取消已查看', wrapDiff: '自动换行',
      splitDiff: '并排对比', unifiedDiff: '统一视图', collapseHunk: '折叠代码段', expandHunk: '展开代码段',
      diffLimit: '已显示 {count} / {total} 行', notesAttached: '该文件的审查意见', missingFile: '文件已不在这个分组中。',
      mentionTitle: '提及文件或插件', mentionFiles: '文件与目录',
      mentionPlugins: '插件', mentionLoading: '正在搜索工作区…',
      mentionEmpty: '没有匹配的文件或插件。',
      mentionFailed: '无法加载候选，可继续输入或直接发送。',
      mentionHint: '↑↓ 选择 · Enter 插入 · Esc 关闭',
      workspaces: '工作空间', currentWorkspace: '当前工作区',
      savedWorkspaces: '已保存的工作区', switchWorkspace: '切换…',
      disconnectWorkspace: '断开连接', removeWorkspace: '移除工作区',
      removeWorkspaceConfirm: '移除这个工作区？',
      removeWorkspaceBody: '从已保存工作区中移除 {workspace}（{alias}）？',
      addWorkspace: '添加工作区', addAndConnect: '添加并连接', browse: '浏览…',
      selectFolder: '选择此目录', parentFolder: '上级目录',
      loadingDirectories: '正在加载目录…', noWorkspaces: '暂无已保存的工作区。',
      noCurrentWorkspace: '当前未连接工作区。',
      hostAlias: '主机别名', workspacePath: '工作区路径',
      workspacePathHelp: '请输入本机的绝对路径。',
      nativeWorkspace: '原生', switchBusy: '请等当前回合结束后再切换工作区。',
      invalidWorkspacePath: '请输入绝对路径的工作区目录。', aliasRequired: '请输入 SSH 主机别名。',
      switchWorkspaceFailed: '切换工作区失败，请查看连接错误。',
      workspaceSwitched: '已切换到 {workspace}。', workspaceDisconnected: '已断开连接。',
      workspaceAdded: '已添加工作区 {workspace}。', workspaceRemoved: '已移除工作区 {workspace}。',
      workspaceLastUsed: '最近使用：{time}',
      queueFailed: '排队的消息发送失败，已放回输入框。',
      noFolders: '这里没有子目录。',
      suggestInspect: '看看项目结构', suggestExplain: '讲解代码结构', suggestTests: '跑一下测试',
      reconnecting: '正在重连…', reconnectLost: '连接中断，正在重连…',
      reconnectDetail: '（第 {attempt}/{max} 次，{seconds}s）',
      reconnectFailed: '重连失败',
      reconnectFailedBody: 'DSH 无法连接 Codex 主机。可立即重试，或断开后更换主机。',
      retryNow: '立即重试', stopReconnect: '停止重连',
      probe: '测试连接', probing: '正在测试连接…', probeFailed: '测试连接失败',
      probeVersion: 'codex', probeLoggedIn: '已登录', probeLoggedOut: '未登录',
      probeSshFailed: 'SSH 检查失败', probeHint: '请检查 SSH 主机别名与 OpenSSH 配置。',
      approvalPolicy: '审批', sandboxPolicy: '沙箱', policyApplying: '正在应用…',
      policyUntrusted: '不可信', policyOnRequest: '需要时请求', policyNever: '从不',
      approvalAskLocal: '运行本机命令前先询问', approvalAuto: '自动批准全部',
      sandboxReadOnly: '只读', sandboxWorkspaceWrite: '工作区写入', sandboxDangerFullAccess: '完全访问（跨沙箱）',
      approvalNativeLocked: '原生模式下由 DSH 工具审批接管。',
      dangerConfirmTitle: '允许跨沙箱访问？',
      dangerConfirmBody: '本会话内 Codex 将获得全盘访问：兼容模式下放宽 Codex 自身沙箱策略；原生模式下由 DSH 执行的本机命令可以访问项目目录之外的路径。只建议对你完全信任的主机和工作区开启。继续？',
      confirm: '允许', cancel: '取消', policySaved: '策略已更新',
      attachImage: '添加图片', image: '图片', imageRemove: '移除图片',
      imageTooLarge: '每张图片不能超过 4 MB（总计 10 MB）。',
      imageInvalid: '只能添加图片文件。', imageLimit: '最多添加 4 张图片。',
      imageOnlyHint: '请添加图片或输入消息。', dropImage: '拖入图片以添加',
      commands: '命令', commandHint: '输入 / 查看命令',
      commandCompact: '压缩上下文', commandStatus: '查看会话状态',
      commandHelp: '查看可用命令', commandNew: '开始新会话',
      commandReview: '审查代码改动', commandNone: '无可用命令。',
      commandUnknown: '未知命令', commandFailed: '命令执行失败。',
      helpTitle: '可用命令',
      statusTitle: '会话状态', statusAccount: '账号', statusPlan: '套餐',
      statusSession: '会话', statusPolicy: '策略', statusConnection: '连接',
      statusUsage: '用量', statusThread: '会话 ID', statusNoAccount: '未登录',
      statusUnavailable: '不可用', statusModel: '模型', statusContext: '上下文',
      statusTokens: 'Token', statusLimits: '额度',
      moreActions: '更多操作', rename: '重命名', renamePrompt: '会话名称', save: '保存',
      forkThread: 'Fork 会话', archiveThread: '归档', unarchiveThread: '取消归档',
      deleteThread: '删除', deleteTitle: '删除这个会话？',
      deleteBody: '该会话将从桥接中移除，无法撤销。',
      deleteConfirm: '删除', archived: '已归档',
      mcpServers: 'MCP 服务器', mcpRefresh: '刷新 MCP 服务器',
      mcpEmpty: '当前会话未配置 MCP 服务器。',
      mcpNotLoaded: '尚未加载 MCP 状态。',
      mcpLoading: '正在检查 MCP 服务器…', mcpFailed: 'MCP 服务器加载失败。',
      mcpReady: '就绪', mcpError: '错误', mcpDisconnected: '未连接',
      mcpTools: '{count} 个工具', mcpAuth: '认证：{status}',
      probe_failed: '测试连接失败。', image_too_large: '图片过大（单张不超过 4 MB）。',
      image_invalid: '所选文件不是有效图片。', invalid_input: '请检查消息与附件。',
      compact_failed: '上下文压缩失败。', fork_failed: 'Fork 会话失败。',
      archive_failed: '归档会话失败。', rename_failed: '重命名会话失败。',
      delete_failed: '删除会话失败。', mcp_failed: '刷新 MCP 服务器失败。',
      approval_unsupported: '当前连接不支持审批策略。',
      invalid_policy: '请选择受支持的审批策略。', invalid_sandbox: '请选择受支持的沙箱策略。',
      invalid_directory: '请选择一个可读取的绝对目录。', directory_unreadable: '无法读取该目录。',
      review_failed: '审查请求失败。',
      probe_unavailable: '当前 DSH profile 无法测试连接。',
      reconnect_failed: '无法恢复与 Codex 主机的连接。',
      already_connected: '该主机已处于连接状态。', codex_error: 'Codex 报告了一个错误。',
      connect_failed: '无法连接 Codex 主机。', inactive_turn: '该轮次已不再活跃。',
      invalid_arguments: '请求参数无效。', invalid_command: '该命令不被允许。',
      invalid_command_directory: '命令的工作目录无效。',
      invalid_command_timeout: '命令超时时间无效。', invalid_message: '消息无效。',
      invalid_native_port: '原生工具端口无效或不可用。', invalid_path: '路径无效。',
      invalid_request: '请求无效。', invalid_rpc: '主机 RPC 请求无效。',
      invalid_test_directory: '测试目录无效。', invalid_text: '文本无效。',
      invalid_thread: '该会话已不可用。', invalid_transport: '不支持所请求的传输方式。',
      invalid_turn: '该轮次已不可用。',
      native_ssh_config_failed: '无法为原生模式准备 SSH 连接。',
      native_ssh_forward_conflict: '原生 SSH 端口已被占用。',
      native_ssh_forward_failed: '无法转发原生 SSH 端口。',
      rpc_backpressure: 'Codex 主机繁忙，请稍后重试。',
      rpc_frame_too_large: 'Codex 返回的数据过大。', rpc_timeout: 'Codex 主机响应超时。',
      shutdown_failed: '连接未能正常关闭。',
      ssh_disconnected: 'SSH 连接已断开。', ssh_failed: '无法建立 SSH 连接。',
      state_invalid: '保存的连接状态无效。', storage_failed: '无法保存连接状态。',
      tool_limit: '一次请求的工具过多。', unavailable: 'Codex 主机不可用。',
      unknown_test_preset: '未知的测试预设。', unknown_tool: '该工具不可用。',
      unsupported_request: 'Codex 主机不支持该请求。',
      autoApprove: '自动批准本机命令', autoApproveShort: '自动批准',
      autoApproveHelp: '对本 DSH profile 内的所有连接都不再询问即运行本机命令。仅在你完全信任这些主机和工作区时开启。',
      autoApproveConfirmTitle: '自动批准所有本机命令？',
      autoApproveConfirmBody: '对本 DSH profile 内的所有连接自动批准本机命令（包括写文件/删除/网络操作），仅在你完全信任这些主机和工作区时开启。',
      autoApproveEnable: '开启自动批准', autoApproveOn: '自动批准已开启', autoApproveOff: '自动批准已关闭',
      autoApproveSavedOn: '已开启自动批准', autoApproveSavedOff: '已关闭自动批准',
      autoApproved: '自动批准', allow: '允许',
      codexThinking: 'Codex 正在思考…', thinkingFor: '思考了 {seconds} 秒',
      historyLoading: '正在加载历史消息…',
      noticeCompaction: '正在压缩上下文…',
      noticeCompacted: '上下文已压缩',
      noticeReview: '审查', noticeSteer: '已引导当前回合', noticeForked: '会话已 Fork',
      noticeCodexWarning: '警告：',
      noticeReasoningHidden: '模型思考了约 {tokens} 个 reasoning tokens，但当前 Codex 版本不回传思考摘要。',
      reviewRunning: 'Codex 正在审查…',
      reviewTarget: '审查范围', reviewWork: '未提交改动', reviewBase: '对比基线分支',
      reviewCommit: '单个提交', reviewStart: '开始审查', reviewRef: '基线分支', reviewSha: '提交 SHA',
      reviewDesktop: 'Codex 会收到本机 Git 状态和已跟踪文件的改动。未跟踪文件只包含路径。',
      reviewSelected: 'Codex 只会收到本机项目中所选范围的 Git 差异。',
      reviewRange: '对比从共同祖先到当前 HEAD 之间已提交的改动。',
      reviewInvalid: '请输入分支名或由 4 至 64 位十六进制字符组成的提交 SHA。',
      reviewComplete: '代码审查完成',
      reviewFindings: '{count} 条发现',
      reviewNoFindings: '未发现问题。',
      reviewFinding: '发现',
      generatedImage: '生成图片',
      generating: '正在生成…',
      agentsCount: '{count} 个 agent',
      settings: '设置',
      settingsSendShortcut: '发送快捷键',
      settingsSendHelp: '选择 Enter 键如何发送消息。',
      settingsSendEnter: 'Enter 发送',
      settingsSendCmdEnter: 'Cmd/Ctrl+Enter 发送',
      settingsFollowUp: '跟进默认方式',
      settingsFollowUpHelp: 'Codex 运行中使用的默认方式。',
      settingsFollowUpQueue: '排队',
      settingsFollowUpSteer: '立即引导',
      settingsNotifications: '桌面通知',
      settingsNotificationsHelp: '切到其他页面或窗口后，任务完成、等待审批或需要回答时发送系统通知。',
      settingsNotificationsUnsupported: '当前环境不支持桌面通知。',
      settingsNotificationsDenied: '通知已被阻止，请在浏览器设置中允许后使用。',
      notificationTitle: 'Codex 完成',
      notificationBody: '本轮已结束。',
      attachFile: '添加文件',
      fileRemove: '移除文件',
      fileTooLarge: '每个文本文件不能超过 256 KB。',
      fileLimit: '最多添加 5 个文本文件。',
      fileTotal: '文本附件总计不能超过 1 MB。',
      fileUnsupported: '暂不支持二进制文件。',
      filesOnly: '文件',
      goalChip: '目标',
      goalTitle: '当前目标',
      goalObjective: '目标',
      goalStatus: '状态',
      goalTokens: 'Token',
      goalClear: '清除目标',
      goalCleared: '目标已清除。',
      goalStatusActive: '进行中',
      goalStatusPaused: '已暂停',
      goalStatusBlocked: '受阻',
      goalStatusUsageLimited: '用量受限',
      goalStatusBudgetLimited: '预算受限',
      goalStatusComplete: '已完成',
      goalEdit: '编辑目标', goalSave: '保存目标', goalRefresh: '刷新目标', goalSaved: '目标已保存。',
      goalObjectiveRequired: '请先填写目标描述。', goalObjectiveTooLong: '目标不能超过 4000 个字符。',
      goalBudget: 'Token 预算', goalBudgetInvalid: 'Token 预算必须是正数。',
      goalBudgetPlaceholder: '可选', goalTime: '已用时间', goalNone: '这个会话还没有设置目标。',
      commandGoal: '编辑会话目标',
      forkNotice: '已 Fork 当前会话。', panelMenu: '面板菜单',
      changesTitle: '变更', changesRefresh: '刷新变更', changesEmpty: '没有本地变更。',
      changesClean: '工作区干净', changesStaged: '已暂存', changesUnstaged: '未暂存',
      changesUntracked: '未跟踪', changesStageAll: '全部暂存', changesUnstageAll: '全部取消暂存',
      changesDiff: '差异', changesDiffEmpty: '该文件没有差异。',
      filterChanges: '按路径筛选', noChangesMatch: '没有匹配的路径。', previousChange: '上一项改动', nextChange: '下一项改动',
      changesTruncated: '差异内容已截断。', changesSelect: '选择文件查看差异。',
      changesLoadFailed: '无法读取本地变更。', changesAhead: '领先 {count}', changesBehind: '落后 {count}',
      changesUnavailable: '当前连接不支持本地变更。',
      changesUnavailableHint: '请连接带 shell 访问的本地工作区后再使用变更面板。',
      stage: '暂存', unstage: '取消暂存', revert: '还原',
      revertTitle: '还原此文件？', revertBody: '丢弃 {path} 的所有本地改动？此操作无法撤销。',
      revertConfirm: '还原文件',
      no_head: '仓库还没有任何提交。', not_tracked: '该文件未被 git 跟踪。',
      invalid_name: '名称需更短，只能包含字母、数字、点、连字符和下划线。',
      worktree_not_found: '该工作树已不在注册列表中。',
      shell_failed: '本地 shell 无法执行该命令。',
      shell_unavailable: '当前配置下本地 shell 不可用。',
      invalid_action: '请选择受支持的操作。',
      auth_refresh_unsupported: '当前桌面使用 SSH 宿主账号，无法在这里刷新 ChatGPT 令牌。',
      git_failed: 'git 命令执行失败。', changes_failed: '变更操作失败。',
      changes_unavailable: '本地变更是不可用的。', branches_failed: '无法加载分支。',
      worktrees_unavailable: '工作树不可用。', worktree_failed: '工作树操作失败。',
      question_expired: '该问题已回答过了。',
      worktreesTitle: '工作树', worktreesRefresh: '刷新工作树', worktreeCreate: '创建工作树',
      worktreeName: '工作树名称', worktreeNameHint: '小写字母、数字、点、横线、下划线，最多 41 个字符。',
      worktreeNameInvalid: '请输入合法的工作树名称。', worktreeEmpty: '还没有工作树。',
      worktreeCurrent: '当前', worktreeRemove: '移除', worktreeRemoveTitle: '移除此工作树？',
      worktreeRemoveBody: '移除 {path} 的工作树？其中的未提交改动可能丢失。',
      worktreeRemoveConfirm: '移除工作树', worktreeConnectTitle: '在新工作树中连接？',
      worktreeConnectBody: '已创建 {path}。要断开当前连接并在新工作树中连接吗？',
      worktreeConnectAction: '连接新工作树', worktreeConnected: '已切换到 {path}。',
      worktreeBranches: '分支', worktreeBranchCurrent: '当前',
      worktreePath: '路径', worktreeBranch: '分支', worktreeHead: 'HEAD',
      inputRequestTitle: 'Codex 需要输入', inputRequestHelp: '回答问题以继续本轮。',
      inputSubmit: '提交答案', inputOther: '其他', inputAnswer: '你的回答', inputSecret: '保密回答',
      inputFailed: '答案发送失败。',
      mcpElicitationTitle: 'MCP 服务器请求', mcpElicitationHelp: '{server} 正在请求输入。',
      mcpAccept: '接受', mcpDecline: '拒绝',
      mentionSkills: '技能',
      mentionApps: '应用',
      mentionBranches: '分支',
      file_invalid: '附件缺少文件名或文本内容。',
      file_too_large: '文本附件过大（单个 256 KB，总计 1 MB）。',
      steer_failed: '无法将消息加入当前回合。',
      goal_failed: '目标更新失败。',
      not_running: '当前没有正在运行的回合。',
    };
    const toolNames = {
      local_git_status: 'git', local_list_files: 'list', local_read_file: 'read', local_run_tests: 'test',
      local_run_command: 'command', native_command: 'command', web_search: 'web', apply_patch: 'applyPatch',
    };
    const changeNames = { write: 'fileWrite', remove: 'fileRemove', mkdir: 'directoryCreate' };
    const statusKeys = {
      approval: 'waiting', queued: 'queued', running: 'running', completed: 'completed',
      failed: 'failed', declined: 'declined', stopped: 'stopped',
    };
    const MAX_IMAGES = 4;
    const MAX_QUEUE_RETRIES = 2;
    const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
    const MAX_IMAGE_TOTAL = 10 * 1024 * 1024;
    const MAX_TEXT_FILES = 5;
    const MAX_TEXT_FILE_BYTES = 256 * 1024;
    const MAX_TEXT_TOTAL = 1024 * 1024;
    const CLIENT_SETTINGS_KEY = 'dshcb:settings:v1';
    // Serialize attachment intake so overlapping drops cannot race past the size/count limits.
    let attachmentLock = Promise.resolve();
    const INPUT_OTHER = '__dshcb_other__';
    const WORKTREE_NAME = /^[a-z0-9][a-z0-9._-]{0,40}$/;
    const TEXT_EXTENSIONS = new Set([
      'txt', 'text', 'md', 'markdown', 'mdx', 'json', 'jsonc', 'json5', 'js', 'mjs', 'cjs', 'jsx',
      'ts', 'tsx', 'mts', 'cts', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'kts', 'c', 'h', 'cc', 'cpp',
      'hpp', 'cs', 'php', 'swift', 'scala', 'sh', 'bash', 'zsh', 'fish', 'ps1', 'bat', 'cmd',
      'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'properties', 'env', 'csv', 'tsv', 'log',
      'sql', 'xml', 'html', 'htm', 'css', 'scss', 'sass', 'less', 'vue', 'svelte', 'graphql',
      'gql', 'proto', 'gradle', 'dockerignore', 'gitignore', 'gitattributes', 'editorconfig',
    ]);
    const TEXT_MIME_TYPES = new Set([
      'application/json', 'application/ld+json', 'application/xml', 'application/xhtml+xml',
      'application/x-yaml', 'application/yaml', 'application/toml', 'application/javascript',
      'application/x-javascript', 'application/x-sh', 'application/x-httpd-php', 'application/sql',
    ]);
    const TEXT_FILE_NAMES = new Set([
      'makefile', 'dockerfile', 'procfile', 'gemfile', 'rakefile', 'cmakelists.txt',
      '.env', '.gitignore', '.gitattributes', '.editorconfig', '.npmrc', '.prettierrc',
    ]);
    const MENTION_KIND_ORDER = ['file', 'dir', 'skill', 'app', 'plugin', 'branch'];
    const mentionSections = [
      { kinds: ['file', 'dir'], title: 'mentionFiles' },
      { kinds: ['skill'], title: 'mentionSkills' },
      { kinds: ['app'], title: 'mentionApps' },
      { kinds: ['plugin'], title: 'mentionPlugins' },
      { kinds: ['branch'], title: 'mentionBranches' },
    ];
    const goalStatusKeys = { active: 'goalStatusActive', paused: 'goalStatusPaused', complete: 'goalStatusComplete' };
    const COMMAND_ORDER = ['compact', 'status', 'help', 'new', 'review', 'goal', 'plan'];
    const commandKeys = {
      plan: 'commandPlan',
      compact: 'commandCompact', status: 'commandStatus', help: 'commandHelp',
      new: 'commandNew', review: 'commandReview', goal: 'commandGoal',
    };
    const baseCommands = ['compact', 'status', 'help', 'new'];
    const policyLabels = { untrusted: 'policyUntrusted', 'on-request': 'policyOnRequest', never: 'policyNever' };
    const sandboxLabels = {
      'read-only': 'sandboxReadOnly', 'workspace-write': 'sandboxWorkspaceWrite',
      'danger-full-access': 'sandboxDangerFullAccess',
    };
    const policyDefaults = ['untrusted', 'on-request', 'never'];
    const sandboxDefaults = ['read-only', 'workspace-write', 'danger-full-access'];
    const styles = [
      '.dshcb{--cb-accent:var(--dsw-alias-state-business-primary,#3b82f6);--cb-accent-fill:var(--dsw-alias-button-primary-fill,var(--dsw-alias-accent,#3b82f6));--cb-accent-ink:var(--dsw-alias-label-primary-foreground,#fff);--cb-line:var(--dsw-alias-border-l2,color-mix(in srgb,var(--dsw-alias-label-secondary) 20%,transparent));--cb-line-strong:var(--dsw-alias-border-l3,color-mix(in srgb,var(--dsw-alias-label-secondary) 32%,transparent));--cb-surface:var(--dsw-alias-bg-layer-1,color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent));--cb-surface-hi:var(--dsw-alias-bg-layer-2,color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent));--cb-soft:var(--dsw-alias-accent-soft,color-mix(in srgb,var(--cb-accent) 10%,transparent));--cb-success:var(--dsw-alias-state-success-primary,#3fae63);--cb-warn:var(--dsw-alias-state-warn-primary,#d99a1f);--cb-error:var(--dsw-alias-state-error-primary,#d9534f);height:100%;min-height:0;width:100%;display:flex;flex-direction:column;color:var(--dsw-alias-label-primary);font:inherit;position:relative;isolation:isolate;}',
      '.dshcb *{box-sizing:border-box;}',
      '.dshcb ::-webkit-scrollbar{width:10px;height:10px;}',
      '.dshcb ::-webkit-scrollbar-track{background:transparent;}',
      '.dshcb ::-webkit-scrollbar-thumb{background:var(--dsw-alias-scrollbar-bg-l,var(--cb-line));border-radius:999px;border:3px solid transparent;background-clip:padding-box;}',
      '.dshcb ::-webkit-scrollbar-thumb:hover{background:var(--dsw-alias-scrollbar-hover-l,var(--cb-line-strong));border:3px solid transparent;background-clip:padding-box;}',
      '@keyframes dshcb-in{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}',
      '@keyframes dshcb-pulse{0%,100%{opacity:.35}50%{opacity:1}}',
      '@keyframes dshcb-blink{0%,80%,100%{opacity:.25;transform:scale(.8)}40%{opacity:1;transform:scale(1)}}',
      '@keyframes dshcb-slide{from{transform:translateX(26px);opacity:0}to{transform:none;opacity:1}}',
      '@keyframes dshcb-fade{from{opacity:0}to{opacity:1}}',
      '@keyframes dshcb-spin{to{transform:rotate(360deg)}}',
      '.dshcb-head{position:relative;padding:14px 24px 13px;display:flex;justify-content:space-between;align-items:center;gap:16px;border-bottom:1px solid var(--cb-line);background:linear-gradient(180deg,color-mix(in srgb,var(--cb-surface) 65%,transparent),transparent);}',
      '.dshcb-brand{display:flex;align-items:center;gap:12px;min-width:0;}',
      '.dshcb-logo{flex:none;width:34px;height:34px;border-radius:11px;display:grid;place-items:center;color:#fff;background:transparent;filter:drop-shadow(0 2px 8px rgba(0,0,0,.35));}',
      '.dshcb-identity{min-width:0;display:flex;flex-direction:column;gap:1px;}',
      '.dshcb-title-row{display:flex;align-items:center;gap:8px;min-width:0;}',
      '.dshcb-head h1,.dshcb-card h2,.dshcb-empty h2{margin:0;font-weight:650;letter-spacing:-.02em;}',
      '.dshcb-head h1{font-size:18px;line-height:1.25;}',
      '.dshcb-sub{font-size:12px;line-height:1.4;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:min(52vw,560px);}',
      '.dshcb-meta{display:flex;align-items:center;gap:8px;font-size:12px;flex:none;}',
      '.dshcb-state{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;color:var(--dsw-alias-label-secondary);background:var(--cb-surface);font-size:11.5px;font-weight:550;border:1px solid transparent;white-space:nowrap;}',
      '.dshcb-state::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;flex:none;}',
      '.dshcb-state[data-connected="true"]{color:var(--cb-success);background:color-mix(in srgb,var(--cb-success) 11%,transparent);border-color:color-mix(in srgb,var(--cb-success) 24%,transparent);}',
      '.dshcb-state[data-connecting="true"]::before{animation:dshcb-pulse 1.15s ease-in-out infinite;}',
      '.dshcb-badge{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;font-size:10.5px;font-weight:650;letter-spacing:.01em;border:1px solid var(--cb-line);color:var(--dsw-alias-label-secondary);background:var(--cb-surface);white-space:nowrap;}',
      '.dshcb-badge-accent{color:var(--cb-accent);border-color:color-mix(in srgb,var(--cb-accent) 30%,transparent);background:var(--cb-soft);}',
      '.dshcb-btn{font:inherit;font-size:12px;font-weight:550;color:var(--dsw-alias-label-secondary);display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:6px 11px;border:1px solid var(--cb-line);border-radius:9px;background:transparent;cursor:pointer;white-space:nowrap;transition:background .15s ease,border-color .15s ease,color .15s ease,transform .12s ease;}',
      '.dshcb-btn svg{flex:none;opacity:.92;}',
      '.dshcb-btn:hover:not(:disabled){color:var(--dsw-alias-label-primary);background:var(--cb-surface-hi);border-color:var(--cb-line-strong);}',
      '.dshcb-btn:active:not(:disabled){transform:translateY(.5px);}',
      '.dshcb-btn:disabled{opacity:.45;cursor:default;}',
      '.dshcb-btn:focus-visible{outline:2px solid var(--cb-accent);outline-offset:2px;}',
      '.dshcb-ghost{border-color:transparent;background:transparent;}',
      '.dshcb-ghost:hover:not(:disabled){border-color:var(--cb-line);}',
      '.dshcb-primary{color:var(--cb-accent);border-color:color-mix(in srgb,var(--cb-accent) 34%,transparent);background:var(--cb-soft);}',
      '.dshcb-primary:hover:not(:disabled){color:var(--cb-accent);background:color-mix(in srgb,var(--cb-accent) 16%,transparent);border-color:color-mix(in srgb,var(--cb-accent) 46%,transparent);}',
      '.dshcb-solid{color:var(--cb-accent-ink);border-color:transparent;background:var(--cb-accent-fill);box-shadow:0 2px 10px color-mix(in srgb,var(--cb-accent-fill) 30%,transparent);}',
      '.dshcb-solid:hover:not(:disabled){color:var(--cb-accent-ink);background:color-mix(in srgb,var(--cb-accent-fill) 86%,#fff);border-color:transparent;}',
      '.dshcb-toolbar{display:flex;align-items:center;gap:12px;padding:9px 24px;border-bottom:1px solid var(--cb-line);flex-wrap:wrap;background:color-mix(in srgb,var(--cb-surface) 42%,transparent);}',
      '.dshcb-controls{display:flex;align-items:center;gap:14px;flex-wrap:wrap;}',
      '.dshcb-control{display:flex;align-items:center;gap:7px;}',
      '.dshcb-control-label{font-size:11px;font-weight:600;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));letter-spacing:.02em;}',
      '.dshcb-select-wrap{position:relative;display:inline-flex;}',
      '.dshcb-select-wrap::after{content:"";position:absolute;right:9px;top:50%;width:5px;height:5px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:translateY(-65%) rotate(45deg);color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));pointer-events:none;}',
      '.dshcb-select{font:inherit;font-size:12px;font-weight:550;color:var(--dsw-alias-label-primary);background:var(--cb-surface);border:1px solid var(--cb-line);border-radius:9px;padding:5px 24px 5px 9px;-webkit-appearance:none;appearance:none;cursor:pointer;max-width:260px;transition:border-color .15s ease,background .15s ease;}',
      '.dshcb-select:hover:not(:disabled){border-color:var(--cb-line-strong);background:var(--cb-surface-hi);}',
      '.dshcb-select:disabled{opacity:.5;cursor:default;}',
      '.dshcb-select:focus-visible{outline:2px solid var(--cb-accent);outline-offset:2px;}',
      '.dshcb-toolbar-spacer{flex:1;min-width:4px;}',
      '.dshcb-chip{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:550;color:var(--dsw-alias-label-secondary);padding:3px 8px;border-radius:999px;background:var(--cb-surface);white-space:nowrap;border:1px solid transparent;}',
      '.dshcb-chip svg{opacity:.7;}',
      '.dshcb-scroll{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;}',
      '.dshcb-flow{width:min(100%,880px);min-height:100%;margin:0 auto;padding:22px 28px 28px;display:flex;flex-direction:column;}',
      '.dshcb-feed{display:flex;flex-direction:column;gap:16px;}',
      '.dshcb-feed>*{animation:dshcb-in .2s ease-out both;}',
      '.dshcb-card{max-width:540px;margin:auto;border:1px solid var(--cb-line);border-radius:18px;padding:26px 26px 24px;background:var(--dsw-alias-settings-card-fill,var(--cb-surface));box-shadow:0 14px 44px rgba(0,0,0,.16),inset 0 1px 0 color-mix(in srgb,#fff 8%,transparent);}',
      '.dshcb-card h2{font-size:22px;line-height:1.25;}',
      '.dshcb-card p{color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.55;margin:8px 0 20px;}',
      '.dshcb-label{display:block;margin-bottom:15px;font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-secondary);}',
      '.dshcb-check{display:flex;align-items:center;gap:8px;cursor:pointer;color:var(--dsw-alias-label-secondary);font-size:12.5px;}',
      '.dshcb-check input{accent-color:var(--cb-accent);width:15px;height:15px;}',
      '.dshcb-hint{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));margin:4px 0 0;}',
      '.dshcb-input,.dshcb-text{font:inherit;color:inherit;border:1px solid var(--cb-line);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,transparent);width:100%;transition:border-color .15s ease,box-shadow .15s ease,background .15s ease;}',
      '.dshcb-input{display:block;margin-top:7px;padding:10px 12px;font-size:13px;}',
      '.dshcb-input::placeholder,.dshcb-text::placeholder{color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-input:hover{border-color:var(--cb-line-strong);}',
      '.dshcb-input:focus,.dshcb-text:focus{outline:none;border-color:color-mix(in srgb,var(--cb-accent) 55%,transparent);box-shadow:0 0 0 3px color-mix(in srgb,var(--cb-accent) 16%,transparent);background:transparent;}',
      '.dshcb-input:focus-visible,.dshcb-btn:focus-visible,.dshcb-select:focus-visible,.dshcb-saved-main:focus-visible,.dshcb-thread:focus-visible,.dshcb-suggestion:focus-visible{outline:2px solid var(--cb-accent);outline-offset:2px;}',
      '.dshcb-actions{display:flex;gap:6px;flex-wrap:wrap;align-items:center;}',
      '.dshcb-card .dshcb-actions{margin-top:4px;gap:8px;}',
      '.dshcb-saved{display:flex;flex-direction:column;gap:8px;margin-bottom:20px;}',
      '.dshcb-saved-head{font-size:10.5px;font-weight:650;letter-spacing:.05em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-saved-row{display:flex;align-items:center;gap:6px;border:1px solid var(--cb-line);border-radius:12px;padding:7px 8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 2.5%,transparent);transition:border-color .15s ease,background .15s ease;}',
      '.dshcb-saved-row:hover{border-color:color-mix(in srgb,var(--cb-accent) 32%,transparent);background:var(--cb-soft);}',
      '.dshcb-saved-main{display:flex;flex-direction:column;align-items:flex-start;gap:2px;flex:1;min-width:0;background:transparent;border:0;color:inherit;font:inherit;cursor:pointer;text-align:left;padding:3px 4px;border-radius:8px;}',
      '.dshcb-saved-main strong{font-size:13px;}',
      '.dshcb-saved-main:hover strong{color:var(--cb-accent);}',
      '.dshcb-empty{margin:auto 0;padding:26px 0;display:flex;flex-direction:column;align-items:center;text-align:center;}',
      '.dshcb-empty-glyph{width:56px;height:56px;border-radius:17px;display:grid;place-items:center;color:#fff;background:linear-gradient(160deg,var(--cb-soft),color-mix(in srgb,var(--dsw-alias-label-primary) 3%,transparent));border:1px solid color-mix(in srgb,var(--cb-accent) 22%,transparent);box-shadow:0 12px 30px color-mix(in srgb,var(--cb-accent-fill) 20%,transparent);}',
      '.dshcb-empty h2{font-size:21px;margin-top:16px;}',
      '.dshcb-empty p{max-width:44ch;margin:8px 0 0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.6;}',
      '.dshcb-suggestions{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:20px;}',
      '.dshcb-suggestion{font:inherit;font-size:12px;color:var(--dsw-alias-label-secondary);border:1px solid var(--cb-line);background:var(--cb-surface);border-radius:999px;padding:6px 13px;cursor:pointer;transition:color .15s ease,border-color .15s ease,background .15s ease,transform .15s ease;}',
      '.dshcb-suggestion:hover{color:var(--cb-accent);border-color:color-mix(in srgb,var(--cb-accent) 40%,transparent);background:var(--cb-soft);transform:translateY(-1px);}',
      '.dshcb-message{min-width:0;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.6;font-size:14px;}',
      '.dshcb-message[data-user="true"]{align-self:flex-end;max-width:88%;padding:10px 14px;border-radius:14px 14px 4px 14px;background:linear-gradient(135deg,color-mix(in srgb,var(--cb-accent) 16%,transparent),color-mix(in srgb,var(--cb-accent) 7%,transparent));border:1px solid color-mix(in srgb,var(--cb-accent) 20%,transparent);}',
      '.dshcb-message[data-user="true"] .dshcb-speaker{display:none;}',
      '.dshcb-speaker{display:block;margin-bottom:5px;font-size:10.5px;font-weight:650;letter-spacing:.04em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-tool{border:1px solid var(--cb-line);border-radius:13px;padding:11px 13px;font-size:12px;min-width:0;background:color-mix(in srgb,var(--dsw-alias-label-primary) 2.5%,transparent);transition:border-color .15s ease,box-shadow .15s ease;}',
      '.dshcb-tool:hover{border-color:var(--cb-line-strong);}',
      '.dshcb-tool[data-status="approval"]{border-color:color-mix(in srgb,var(--cb-accent) 40%,transparent);box-shadow:0 0 0 3px color-mix(in srgb,var(--cb-accent) 10%,transparent);}',
      '.dshcb-tool-details{display:block;}',
      '.dshcb-tool-details>summary{list-style:none;cursor:pointer;margin:0;}',
      '.dshcb-tool-details>summary::-webkit-details-marker{display:none;}',
      '.dshcb-tool-details[open]>summary{margin-bottom:4px;}',
      '.dshcb-tool-body{display:flex;flex-direction:column;gap:2px;padding-top:4px;}',
      '.dshcb-tool-output{display:flex;flex-direction:column;gap:2px;}',
      '.dshcb-tool-hint{color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));font-size:11px;}',
      '.dshcb-tool-title{display:flex;align-items:center;gap:7px;margin-bottom:4px;min-width:0;flex-wrap:wrap;}',
      '.dshcb-tool-icon{flex:none;width:22px;height:22px;border-radius:7px;display:grid;place-items:center;color:var(--dsw-alias-label-secondary);background:var(--cb-surface-hi);}',
      '.dshcb-tool-title strong{font-size:12.5px;font-weight:600;overflow-wrap:anywhere;}',
      '.dshcb-tool-state{display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-tool[data-status="approval"] .dshcb-tool-state,.dshcb-tool[data-status="running"] .dshcb-tool-state,.dshcb-tool[data-status="queued"] .dshcb-tool-state{color:var(--cb-accent);}',
      '.dshcb-tool[data-status="completed"] .dshcb-tool-state{color:var(--cb-success);}',
      '.dshcb-tool[data-status="failed"] .dshcb-tool-state{color:var(--cb-error);}',
      '.dshcb-dot{width:6px;height:6px;border-radius:50%;background:currentColor;flex:none;}',
      '.dshcb-dot[data-status="running"],.dshcb-dot[data-status="queued"]{animation:dshcb-pulse 1.2s ease-in-out infinite;}',
      '.dshcb-tool-path,.dshcb-tool-label{color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));font-size:11px;overflow-wrap:anywhere;}',
      '.dshcb-tool code,.dshcb-tool pre{white-space:pre-wrap;overflow-wrap:anywhere;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;display:block;margin:6px 0;font-size:11.5px;line-height:1.55;}',
      '.dshcb-tool pre{max-height:300px;overflow:auto;padding:9px 10px;background:var(--cb-surface-hi);border:1px solid var(--cb-line);border-radius:9px;}',
      '.dshcb-tool pre.dshcb-command{tab-size:4;}',
      '.dshcb-tool pre[tabindex]:focus-visible{outline:2px solid var(--cb-accent);outline-offset:2px;}',
      '.dshcb-tool details>summary{cursor:pointer;color:var(--dsw-alias-label-secondary);font-size:11.5px;width:fit-content;list-style:none;}',
      '.dshcb-tool details>summary::-webkit-details-marker{display:none;}',
      '.dshcb-tool details>summary::before{content:">";display:inline-block;margin-right:5px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));transform:rotate(0deg);transition:transform .15s ease;}',
      '.dshcb-tool details[open]>summary::before{transform:rotate(90deg);}',
      '.dshcb-reasoning{border:1px solid var(--cb-line);border-radius:13px;padding:9px 12px;font-size:12px;color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 2%,transparent);}',
      '.dshcb-reasoning[data-running="true"]{display:flex;align-items:center;gap:8px;}',
      '.dshcb-reasoning>summary{cursor:pointer;font-weight:600;color:var(--dsw-alias-label-secondary);display:flex;align-items:center;gap:8px;list-style:none;}',
      '.dshcb-reasoning>summary::-webkit-details-marker{display:none;}',
      '.dshcb-reasoning>summary::before{content:">";color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));transition:transform .15s ease;}',
      '.dshcb-reasoning[open]>summary::before{transform:rotate(90deg);}',
      '.dshcb-reasoning-body{margin-top:8px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.6;max-height:280px;overflow:auto;border-left:2px solid var(--cb-line);padding-left:10px;}',
      '.dshcb-dots{display:inline-flex;gap:3px;align-items:center;}',
      '.dshcb-dots i{width:4px;height:4px;border-radius:50%;background:currentColor;animation:dshcb-blink 1.3s infinite ease-in-out;}',
      '.dshcb-dots i:nth-child(2){animation-delay:.18s;}',
      '.dshcb-dots i:nth-child(3){animation-delay:.36s;}',
      '.dshcb-plan{border:1px solid color-mix(in srgb,var(--cb-accent) 26%,transparent);border-radius:14px;padding:13px 15px;margin-bottom:16px;font-size:12.5px;background:linear-gradient(180deg,color-mix(in srgb,var(--cb-accent) 7%,transparent),color-mix(in srgb,var(--cb-accent) 3%,transparent));}',
      '.dshcb-plan-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;}',
      '.dshcb-plan-title{font-weight:650;color:var(--dsw-alias-label-primary);}',
      '.dshcb-plan-count{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-plan-track{height:3px;border-radius:999px;background:var(--cb-line);overflow:hidden;margin-bottom:9px;}',
      '.dshcb-plan-track span{display:block;height:100%;border-radius:999px;background:var(--cb-accent);transition:width .25s ease;}',
      '.dshcb-plan-explain{margin:0 0 8px;color:var(--dsw-alias-label-secondary);}',
      '.dshcb-plan ol{margin:0;padding-inline-start:0;list-style:none;display:flex;flex-direction:column;gap:6px;}',
      '.dshcb-plan li{display:flex;gap:9px;line-height:1.45;align-items:flex-start;}',
      '.dshcb-plan-mark{flex:none;width:15px;height:15px;border-radius:50%;border:1.5px solid var(--cb-line-strong);display:grid;place-items:center;font-size:9px;color:transparent;margin-top:1px;}',
      '.dshcb-plan li[data-status="completed"]{color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-plan li[data-status="completed"] .dshcb-plan-mark{background:var(--cb-success);border-color:var(--cb-success);color:#fff;}',
      '.dshcb-plan li[data-status="inProgress"] .dshcb-plan-mark{border-color:var(--cb-accent);border-top-color:transparent;animation:dshcb-spin .9s linear infinite;}',
      '.dshcb-note{margin:0 0 14px;color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:1.5;padding:8px 11px;border-radius:10px;background:var(--cb-surface);border:1px solid var(--cb-line);}',
      '.dshcb-footer{padding:12px 24px 14px;border-top:1px solid var(--cb-line);background:color-mix(in srgb,var(--cb-surface) 52%,transparent);}',
      '.dshcb-composer{width:min(100%,800px);margin:0 auto;}',
      '.dshcb-compose-box{display:flex;flex-direction:column;gap:6px;border:1px solid var(--cb-line-strong);border-radius:22px;padding:12px 12px 10px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,transparent);transition:border-color .15s ease,box-shadow .15s ease,background .15s ease;min-height:98px;}',
      '.dshcb-compose-box:focus-within{border-color:color-mix(in srgb,var(--cb-accent) 30%,var(--cb-line-strong));box-shadow:0 0 0 2px color-mix(in srgb,var(--cb-accent) 8%,transparent);background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);}',
      '.dshcb-compose-box .dshcb-text{min-height:24px;max-height:132px;resize:none;padding:2px 2px 4px;border:0;background:transparent;box-shadow:none;line-height:1.5;font-size:14px;field-sizing:content;overflow-y:auto;}',
      '.dshcb-compose-box .dshcb-text:focus{box-shadow:none;}',
      '.dshcb-prompt-row{display:flex;flex-direction:column;}',
      '.dshcb-compose-bar{display:flex;align-items:center;gap:6px;height:44px;margin-top:auto;}',
      '.dshcb-compose-tools{display:flex;align-items:center;gap:4px;min-width:0;}',
      '.dshcb-compose-spacer{flex:1;}',
      '.dshcb-send-btn{flex:none;width:34px;height:34px;min-width:34px;padding:0;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;}',
      '.dshcb-send-btn:disabled{opacity:.4;}',
      '.dshcb-stop-btn{border-radius:10px;background:color-mix(in srgb,var(--cb-error) 14%,transparent);color:var(--cb-error);border-color:color-mix(in srgb,var(--cb-error) 34%,transparent);}',
      '.dshcb-stop-btn:hover:not(:disabled){background:color-mix(in srgb,var(--cb-error) 22%,transparent);}',
      '.dshcb-tool-toggle{width:30px;height:30px;padding:0;border-radius:9px;}',
      '.dshcb-tool-toggle[data-mode="steer"]:not(:disabled){color:var(--cb-accent);border-color:color-mix(in srgb,var(--cb-accent) 45%,transparent);background:color-mix(in srgb,var(--cb-accent) 10%,transparent);}',
      '.dshcb-tool-toggle[data-idle="true"]{opacity:.55;}',
      '.dshcb-model-wrap{position:relative;flex:none;max-width:46%;}',
      '.dshcb-model-chip{display:inline-flex;align-items:baseline;gap:1px;max-width:100%;padding:5px 9px;border-radius:999px;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11.5px;line-height:1.2;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:background .15s ease,border-color .15s ease,color .15s ease;}',
      '.dshcb-model-chip:hover:not(:disabled){background:var(--cb-surface);border-color:var(--cb-line);color:var(--dsw-alias-label-primary);}',
      '.dshcb-model-chip:disabled{opacity:.55;cursor:default;}',
      '.dshcb-model-name{overflow:hidden;text-overflow:ellipsis;}',
      '.dshcb-model-effort{color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-model-menu{position:absolute;right:0;bottom:calc(100% + 8px);z-index:6;width:min(320px,78vw);display:flex;flex-direction:column;gap:2px;padding:6px;border:1px solid var(--cb-line-strong);border-radius:14px;background:var(--dsw-alias-bg-base,Canvas);box-shadow:0 18px 44px rgba(0,0,0,.3);animation:dshcb-in .16s ease;max-height:340px;overflow:auto;}',
      '.dshcb-model-menu-head{font-size:10px;font-weight:650;letter-spacing:.05em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));padding:5px 8px 3px;}',
      '.dshcb-model-menu-empty{padding:6px 8px;font-size:11.5px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-model-option{display:flex;flex-direction:column;align-items:flex-start;gap:2px;width:100%;text-align:left;padding:7px 9px;border:0;border-radius:9px;background:transparent;color:inherit;font:inherit;cursor:pointer;}',
      '.dshcb-model-option:hover,.dshcb-model-option[data-active="true"]{background:var(--cb-soft);}',
      '.dshcb-model-option[data-active="true"] .dshcb-model-option-name{color:var(--cb-accent);}',
      '.dshcb-model-option-name{font-size:12.5px;font-weight:600;}',
      '.dshcb-model-option-desc{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));line-height:1.4;}',
      '.dshcb-queue{display:flex;flex-direction:column;gap:4px;margin:0 0 7px;}',
      '.dshcb-queue-title{font-size:10px;font-weight:650;letter-spacing:.05em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-queue-chip{display:flex;align-items:center;gap:7px;min-width:0;padding:4px 5px 4px 10px;border:1px solid var(--cb-line);border-radius:10px;background:var(--cb-surface);font-size:11.5px;color:var(--dsw-alias-label-secondary);}',
      '.dshcb-queue-chip[data-mode="steer"]{border-color:color-mix(in srgb,var(--cb-accent) 34%,transparent);background:color-mix(in srgb,var(--cb-accent) 7%,transparent);}',
      '.dshcb-queue-label{flex:none;font-size:10px;font-weight:650;letter-spacing:.04em;text-transform:uppercase;color:var(--cb-accent);}',
      '.dshcb-queue-chip[data-mode="steer"] .dshcb-queue-label{color:var(--cb-warn);}',
      '.dshcb-queue-text{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);}',
      '.dshcb-queue-cancel{flex:none;width:22px;height:22px;padding:0;border-radius:6px;}',
      '.dshcb-mention{position:absolute;left:0;right:0;bottom:calc(100% + 7px);z-index:5;display:flex;flex-direction:column;gap:1px;padding:6px;border:1px solid var(--cb-line-strong);border-radius:14px;background:var(--dsw-alias-bg-base,Canvas);box-shadow:0 18px 44px rgba(0,0,0,.3);animation:dshcb-in .16s ease;max-height:320px;overflow:auto;}',
      '.dshcb-mention-title{font-size:10px;font-weight:650;letter-spacing:.05em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));padding:4px 8px 3px;}',
      '.dshcb-mention-head{font-size:10px;font-weight:650;letter-spacing:.04em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));padding:5px 8px 2px;}',
      '.dshcb-mention-item{display:flex;align-items:center;gap:8px;width:100%;text-align:left;padding:6px 8px;border:0;border-radius:8px;background:transparent;color:inherit;font:inherit;font-size:12px;cursor:pointer;min-width:0;}',
      '.dshcb-mention-item svg{flex:none;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-mention-item:hover,.dshcb-mention-item[data-active="true"]{background:var(--cb-soft);}',
      '.dshcb-mention-item[data-active="true"] svg{color:var(--cb-accent);}',
      '.dshcb-mention-path{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--dsw-alias-font-mono,ui-monospace,SFMono-Regular,Menlo,monospace);font-size:11.5px;}',
      '.dshcb-mention-prefix{color:var(--cb-accent);font-weight:700;margin-inline-end:1px;}',
      '.dshcb-settings-btn{width:30px;height:30px;padding:0;border-radius:9px;}',
      '.dshcb-mention-detail{flex:none;font-size:10.5px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-mention-empty{padding:9px 10px;font-size:11.5px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));line-height:1.45;}',
      '.dshcb-mention[data-failed="true"] .dshcb-mention-empty{color:var(--cb-error);}',
      '.dshcb-mention-hint{padding:4px 8px 2px;font-size:10px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-workspace-chip{display:inline-flex;align-items:center;gap:5px;max-width:min(52vw,560px);padding:2px 8px 2px 6px;border-radius:999px;border:1px solid var(--cb-line);background:var(--cb-surface);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:1.4;cursor:pointer;transition:background .15s ease,border-color .15s ease,color .15s ease;}',
      '.dshcb-workspace-chip-caret{display:inline-flex;align-items:center;opacity:.7;}',
      '.dshcb-workspace-chip-caret svg{transform:rotate(90deg);}',
      '.dshcb-control-workspace .dshcb-workspace-chip{max-width:min(34vw,320px);height:100%;}',
      '.dshcb-control-workspace .dshcb-workspace-chip-name{max-width:220px;}',
      '.dshcb-workspace-chip:hover{border-color:var(--cb-line);background:var(--cb-surface);color:var(--dsw-alias-label-primary);}',
      '.dshcb-workspace-chip svg{flex:none;opacity:.8;}',
      '.dshcb-workspace-chip-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.dshcb-saved-head{display:flex;align-items:center;justify-content:space-between;gap:8px;}',
      '.dshcb-saved-manage{padding:2px 8px;font-size:10.5px;border-radius:7px;}',
      '.dshcb-workspace-overlay{z-index:6;align-items:flex-start;padding:24px 12px;overflow:auto;}',
      '.dshcb-browse-overlay{z-index:7;}',
      '.dshcb-confirm-overlay{z-index:8;}',
      '.dshcb-workspace-modal{width:min(560px,94%);max-height:calc(100% - 24px);}',
      '.dshcb-workspace-section{display:flex;flex-direction:column;gap:8px;padding:10px 0 2px;border-top:1px solid var(--cb-line);}',
      '.dshcb-workspace-section:first-of-type{border-top:0;padding-top:0;}',
      '.dshcb-workspace-section-head{font-size:10.5px;font-weight:650;letter-spacing:.05em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-workspace-error{padding:8px 10px;border-radius:9px;border:1px solid color-mix(in srgb,var(--cb-error) 30%,transparent);background:color-mix(in srgb,var(--cb-error) 8%,transparent);color:var(--cb-error);font-size:12px;line-height:1.45;overflow-wrap:anywhere;}',
      '.dshcb-workspace-current{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border:1px solid var(--cb-line);border-radius:12px;background:var(--cb-surface);}',
      '.dshcb-workspace-title{display:flex;align-items:center;gap:7px;font-size:13.5px;font-weight:650;overflow-wrap:anywhere;}',
      '.dshcb-workspace-fullpath{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));overflow-wrap:anywhere;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.dshcb-workspace-row{display:flex;align-items:center;gap:6px;border:1px solid var(--cb-line);border-radius:12px;padding:6px 7px 6px 9px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 2%,transparent);transition:border-color .15s ease,background .15s ease;}',
      '.dshcb-workspace-row:hover{border-color:color-mix(in srgb,var(--cb-accent) 32%,transparent);background:var(--cb-soft);}',
      '.dshcb-workspace-row[data-current="true"]{border-color:color-mix(in srgb,var(--cb-accent) 52%,transparent);background:var(--cb-soft);}',
      '.dshcb-workspace-main{display:flex;align-items:baseline;flex-wrap:wrap;gap:5px 8px;flex:1;min-width:0;padding:3px 2px;border:0;border-radius:8px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;}',
      '.dshcb-workspace-main:disabled{cursor:default;opacity:.85;}',
      '.dshcb-workspace-name{font-size:13px;font-weight:600;overflow-wrap:anywhere;}',
      '.dshcb-workspace-alias{font-size:10.5px;padding:1px 6px;border-radius:999px;background:var(--cb-surface-hi);color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-workspace-row .dshcb-workspace-fullpath{flex-basis:100%;}',
      '.dshcb-workspace-used{font-size:10.5px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-workspace-remove{flex:none;width:27px;height:27px;padding:0;border-radius:8px;}',
      '.dshcb-workspace-add{display:flex;flex-direction:column;gap:2px;padding-top:4px;}',
      '.dshcb-workspace-add .dshcb-label{margin:9px 0 0;font-weight:550;}',
      '.dshcb-workspace-add .dshcb-label .dshcb-input{margin-top:5px;}',
      '.dshcb-workspace-path-row{display:flex;gap:6px;align-items:center;margin-top:5px;}',
      '.dshcb-workspace-path-row .dshcb-input{margin-top:0;flex:1;}',
      '.dshcb-workspace-add .dshcb-hint{margin:6px 0 0;}',
      '.dshcb-workspace-add .dshcb-actions{margin-top:10px;}',
      '.dshcb-browse-modal{width:min(520px,94%);}',
      '.dshcb-browse-path{padding:7px 10px;border:1px solid var(--cb-line);border-radius:9px;background:var(--cb-surface);font-family:var(--dsw-alias-font-mono,ui-monospace,SFMono-Regular,Menlo,monospace);font-size:11.5px;overflow-wrap:anywhere;}',
      '.dshcb-browse-list{display:flex;flex-direction:column;gap:1px;max-height:300px;overflow:auto;padding:2px;}',
      '.dshcb-browse-item{display:flex;align-items:center;gap:8px;width:100%;padding:7px 8px;border:0;border-radius:8px;background:transparent;color:inherit;font:inherit;font-size:12.5px;text-align:left;cursor:pointer;min-width:0;}',
      '.dshcb-browse-item svg{flex:none;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-browse-item:hover{background:var(--cb-soft);}',
      '.dshcb-browse-item span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.dshcb-browse-empty{padding:10px 8px;font-size:12px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-status{width:min(100%,800px);margin:9px auto 0;display:flex;gap:7px;flex-wrap:wrap;align-items:center;font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-meter{display:inline-flex;align-items:center;gap:6px;padding:3px 8px;border-radius:999px;background:var(--cb-surface);}',
      '.dshcb-meter-track{width:42px;height:4px;border-radius:999px;background:var(--cb-line);overflow:hidden;}',
      '.dshcb-meter-fill{display:block;height:100%;border-radius:999px;background:var(--cb-accent);transition:width .25s ease;}',
      '.dshcb-meter-fill[data-tone="warn"]{background:var(--cb-warn);}',
      '.dshcb-meter-fill[data-tone="high"]{background:var(--cb-error);}',
      '.dshcb-meter-value{font-weight:600;color:var(--dsw-alias-label-secondary);}',
      '.dshcb-error{margin:0 auto 10px;max-width:800px;font-size:12.5px;color:var(--cb-error);overflow-wrap:anywhere;padding:8px 11px;border-radius:10px;border:1px solid color-mix(in srgb,var(--cb-error) 30%,transparent);background:color-mix(in srgb,var(--cb-error) 8%,transparent);}',
      '.dshcb-overlay{position:absolute;inset:0;background:var(--dsw-alias-bg-mask-1,color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent));backdrop-filter:blur(2px);display:flex;justify-content:flex-end;z-index:5;animation:dshcb-fade .18s ease;}',
      '.dshcb-drawer{width:min(440px,94%);height:100%;overflow:auto;background:var(--dsw-alias-bg-base,Canvas);border-inline-start:1px solid var(--cb-line);box-shadow:-18px 0 44px rgba(0,0,0,.22);padding:18px;display:flex;flex-direction:column;gap:9px;animation:dshcb-slide .22s cubic-bezier(.2,.8,.2,1);}',
      '.dshcb-drawer-head{display:flex;align-items:center;gap:8px;margin-bottom:4px;}',
      '.dshcb-drawer-head strong{flex:none;font-size:15px;letter-spacing:-.01em;}',
      '.dshcb-drawer-head .dshcb-input{margin:0;flex:1;padding:7px 10px;border-radius:9px;font-size:12px;}',
      '.dshcb-thread{display:flex;flex-direction:column;align-items:flex-start;gap:3px;width:100%;text-align:left;background:transparent;border:1px solid var(--cb-line);border-radius:12px;padding:10px 12px;font:inherit;color:inherit;cursor:pointer;transition:border-color .15s ease,background .15s ease,transform .15s ease;}',
      '.dshcb-thread:hover:not(:disabled){border-color:color-mix(in srgb,var(--cb-accent) 40%,transparent);background:var(--cb-soft);transform:translateX(2px);}',
      '.dshcb-thread[data-active="true"]{border-color:color-mix(in srgb,var(--cb-accent) 55%,transparent);background:var(--cb-soft);}',
      '.dshcb-thread:disabled{opacity:.55;cursor:default;}',
      '.dshcb-thread-name{font-size:13px;font-weight:600;overflow-wrap:anywhere;}',
      '.dshcb-thread-meta{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '@media(max-width:560px){.dshcb-head,.dshcb-toolbar,.dshcb-footer{padding-inline:14px}.dshcb-reconnect{margin:8px 14px 0}.dshcb-flow{padding:16px 14px 20px}.dshcb-card{margin:8px auto;padding:18px}.dshcb-meta{gap:5px}.dshcb-brand{gap:9px}.dshcb-logo{width:30px;height:30px}.dshcb-sub{max-width:42vw}.dshcb-status{font-size:10.5px}}',
      '.dshcb-probe{display:flex;flex-wrap:wrap;gap:6px;align-items:baseline;margin:0 0 15px;padding:8px 11px;border-radius:10px;border:1px solid var(--cb-line);background:var(--cb-surface);font-size:12px;line-height:1.45;overflow-wrap:anywhere;}',
      '.dshcb-probe[data-ok="true"]{color:var(--cb-success);border-color:color-mix(in srgb,var(--cb-success) 28%,transparent);background:color-mix(in srgb,var(--cb-success) 8%,transparent);}',
      '.dshcb-probe[data-ok="false"]{color:var(--cb-error);border-color:color-mix(in srgb,var(--cb-error) 30%,transparent);background:color-mix(in srgb,var(--cb-error) 8%,transparent);}',
      '.dshcb-probe-icon{font-weight:700;}',
      '.dshcb-probe-hint{flex-basis:100%;font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-probe .dshcb-dots{align-self:center;}',
      '.dshcb-saved-summary{font-size:10.5px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-saved-probe{width:27px;height:27px;padding:0;flex:none;}',
      '.dshcb-toast{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:550;color:var(--cb-success);border:1px solid color-mix(in srgb,var(--cb-success) 30%,transparent);background:color-mix(in srgb,var(--cb-success) 10%,transparent);animation:dshcb-in .2s ease;white-space:nowrap;}',
      '.dshcb-reconnect{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:10px 24px 0;padding:11px 14px;border-radius:12px;border:1px solid color-mix(in srgb,var(--cb-warn) 40%,transparent);background:color-mix(in srgb,var(--cb-warn) 12%,transparent);color:var(--dsw-alias-label-primary);font-size:12.5px;line-height:1.45;animation:dshcb-in .2s ease;}',
      '.dshcb-reconnect[data-failed="true"]{border-color:color-mix(in srgb,var(--cb-error) 42%,transparent);background:color-mix(in srgb,var(--cb-error) 10%,transparent);}',
      '.dshcb-reconnect-text{display:flex;flex-wrap:wrap;align-items:baseline;gap:7px;min-width:0;}',
      '.dshcb-reconnect-text strong{font-weight:650;}',
      '.dshcb-reconnect-text span{color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));font-size:11.5px;}',
      '.dshcb-reconnect-failed-body{flex-basis:100%;margin:0;color:var(--dsw-alias-label-secondary);font-size:11.5px;}',
      '.dshcb-notice{display:flex;align-items:flex-start;justify-content:center;gap:8px;padding:8px 12px;border-radius:10px;border:1px solid var(--cb-line);background:var(--cb-surface);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.5;text-align:center;white-space:pre-wrap;overflow-wrap:anywhere;}',
      '.dshcb-notice[data-tone="error"]{color:var(--cb-error);border-color:color-mix(in srgb,var(--cb-error) 30%,transparent);background:color-mix(in srgb,var(--cb-error) 8%,transparent);text-align:left;}',
      '.dshcb-notice svg{flex:none;margin-top:2px;opacity:.85;}',
      '.dshcb-image-row{display:flex;justify-content:flex-end;}',
      '.dshcb-image-open{padding:0;border:1px solid color-mix(in srgb,var(--cb-accent) 22%,transparent);border-radius:12px;overflow:hidden;background:var(--cb-surface);cursor:zoom-in;max-width:min(300px,62%);transition:border-color .15s ease,transform .15s ease;}',
      '.dshcb-image-open:hover{border-color:color-mix(in srgb,var(--cb-accent) 48%,transparent);transform:translateY(-1px);}',
      '.dshcb-image-open:focus-visible{outline:2px solid var(--cb-accent);outline-offset:2px;}',
      '.dshcb-image-thumb{display:block;max-width:100%;max-height:210px;object-fit:cover;}',
      '.dshcb-image-placeholder{display:inline-flex;align-items:center;gap:6px;max-width:min(300px,62%);padding:6px 10px;border-radius:10px;border:1px dashed color-mix(in srgb,var(--cb-accent) 30%,transparent);background:color-mix(in srgb,var(--cb-accent) 6%,transparent);color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.3;overflow:hidden;}',
      '.dshcb-image-placeholder svg{flex:none;color:var(--cb-accent);}',
      '.dshcb-image-placeholder-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.dshcb-image-placeholder-size{flex:none;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-lightbox{position:absolute;inset:0;z-index:8;display:flex;align-items:center;justify-content:center;padding:28px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 68%,transparent);backdrop-filter:blur(3px);animation:dshcb-fade .16s ease;cursor:zoom-out;}',
      '.dshcb-lightbox-image{max-width:min(94%,1100px);max-height:88%;border-radius:10px;box-shadow:0 24px 64px rgba(0,0,0,.45);cursor:zoom-out;animation:dshcb-in .16s ease;}',
      '.dshcb-lightbox-close{position:absolute;top:14px;right:16px;display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9px;border:1px solid color-mix(in srgb,var(--cb-line-strong) 70%,transparent);background:color-mix(in srgb,var(--dsw-alias-bg-base,Canvas) 82%,transparent);color:var(--dsw-alias-label-primary);font-size:18px;line-height:1;cursor:pointer;}',
      '.dshcb-lightbox-close:hover{border-color:var(--cb-accent);color:var(--cb-accent);}',
      '.dshcb-compose-area{position:relative;width:min(100%,800px);margin:0 auto;}',
      '.dshcb-compose-area .dshcb-composer{width:100%;}',
      '.dshcb-compose-box[data-dragging="true"]{border-color:var(--cb-accent);background:var(--cb-soft);box-shadow:0 0 0 3px color-mix(in srgb,var(--cb-accent) 18%,transparent);}',
      '.dshcb-attachments{display:flex;flex-wrap:wrap;gap:6px;padding:2px 0 5px;}',
      '.dshcb-attachment{display:flex;align-items:center;gap:7px;max-width:250px;padding:3px 4px 3px 3px;border:1px solid var(--cb-line);border-radius:10px;background:var(--cb-surface);}',
      '.dshcb-attachment-thumb{flex:none;width:34px;height:34px;object-fit:cover;border-radius:7px;display:block;}',
      '.dshcb-attachment-meta{display:flex;flex-direction:column;min-width:0;line-height:1.3;}',
      '.dshcb-attachment-name{font-size:11.5px;font-weight:550;color:var(--dsw-alias-label-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.dshcb-attachment-size{font-size:10px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-attachment-remove{flex:none;width:24px;height:24px;padding:0;border-radius:7px;}',
      '.dshcb-attach-error{margin:0 0 7px;padding:2px 2px;font-size:11.5px;color:var(--cb-error);overflow-wrap:anywhere;}',
      '.dshcb-attach-btn{width:30px;height:30px;padding:0;border-radius:9px;}',
      '.dshcb-palette{position:absolute;left:0;right:0;bottom:calc(100% + 7px);z-index:4;display:flex;flex-direction:column;gap:2px;padding:5px;border:1px solid var(--cb-line-strong);border-radius:13px;background:var(--dsw-alias-bg-base,Canvas);box-shadow:0 18px 40px rgba(0,0,0,.3);animation:dshcb-in .16s ease;max-height:280px;overflow:auto;}',
      '.dshcb-palette-head{font-size:10px;font-weight:650;letter-spacing:.05em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));padding:4px 8px 3px;}',
      '.dshcb-palette-item{display:flex;align-items:center;gap:10px;width:100%;text-align:left;padding:7px 8px;border:0;border-radius:9px;background:transparent;color:inherit;font:inherit;cursor:pointer;}',
      '.dshcb-palette-item:hover,.dshcb-palette-item[data-active="true"]{background:var(--cb-soft);}',
      '.dshcb-palette-item[data-active="true"] .dshcb-palette-cmd{color:var(--cb-accent);}',
      '.dshcb-palette-cmd{flex:none;min-width:78px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary);}',
      '.dshcb-palette-desc{font-size:11.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.dshcb-overlay-center{justify-content:center;align-items:center;}',
      '.dshcb-modal{width:min(500px,92%);max-height:84%;overflow:auto;display:flex;flex-direction:column;gap:12px;padding:20px 20px 18px;border:1px solid var(--cb-line-strong);border-radius:16px;background:var(--dsw-alias-bg-base,Canvas);box-shadow:0 24px 60px rgba(0,0,0,.32);animation:dshcb-in .18s ease;}',
      '.dshcb-modal-head{display:flex;align-items:center;justify-content:space-between;gap:10px;}',
      '.dshcb-modal-head strong{font-size:15px;font-weight:650;letter-spacing:-.01em;}',
      '.dshcb-modal p{margin:0;font-size:12.5px;line-height:1.6;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere;}',
      '.dshcb-status-list{display:flex;flex-direction:column;margin:0;}',
      '.dshcb-status-row{display:flex;justify-content:space-between;align-items:baseline;gap:16px;padding:7px 0;border-bottom:1px solid var(--cb-line);font-size:12px;}',
      '.dshcb-status-row:last-child{border-bottom:0;}',
      '.dshcb-status-row dt{flex:none;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-status-row dd{margin:0;text-align:right;overflow-wrap:anywhere;color:var(--dsw-alias-label-primary);}',
      '.dshcb-drawer-scroll{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:9px;margin:0 -4px;padding:0 4px;}',
      '.dshcb-thread-row{display:flex;flex-direction:column;gap:4px;}',
      '.dshcb-thread-row-head{display:flex;align-items:stretch;gap:4px;min-width:0;}',
      '.dshcb-thread-row .dshcb-thread{flex:1;min-width:0;}',
      '.dshcb-thread-more{flex:none;align-self:center;padding:2px 8px;font-size:16px;line-height:1;border-radius:8px;opacity:0;transition:opacity .15s ease;}',
      '.dshcb-thread-row:hover .dshcb-thread-more,.dshcb-thread-more:focus-visible,.dshcb-thread-row[data-menu="true"] .dshcb-thread-more{opacity:1;}',
      '.dshcb-thread-more:focus-visible{opacity:1;}',
      '.dshcb-thread-badge{display:inline-flex;align-items:center;padding:1px 7px;border-radius:999px;font-size:10px;font-weight:650;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));border:1px solid var(--cb-line);margin-inline-start:6px;}',
      '.dshcb-thread-menu{display:flex;flex-direction:column;gap:2px;width:100%;padding:5px;border:1px solid var(--cb-line-strong);border-radius:12px;background:var(--dsw-alias-bg-base,Canvas);box-shadow:0 8px 20px rgba(0,0,0,.18);animation:dshcb-in .14s ease;}',
      '.dshcb-menu-item{display:flex;align-items:center;gap:8px;width:100%;padding:7px 9px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12.5px;text-align:left;cursor:pointer;}',
      '.dshcb-menu-item:hover{background:var(--cb-surface-hi);color:var(--dsw-alias-label-primary);}',
      '.dshcb-menu-item[data-danger="true"]{color:var(--cb-error);}',
      '.dshcb-menu-item[data-danger="true"]:hover{background:color-mix(in srgb,var(--cb-error) 10%,transparent);}',
      '.dshcb-thread-rename{display:flex;align-items:center;gap:5px;flex:1;min-width:0;padding:2px 0;}',
      '.dshcb-thread-rename .dshcb-input{margin:0;padding:7px 9px;font-size:12px;border-radius:9px;}',
      '.dshcb-drawer-sep{height:1px;flex:none;background:var(--cb-line);margin:8px 0 4px;}',
      '.dshcb-drawer-section{display:flex;flex-direction:column;gap:8px;flex:none;}',
      '.dshcb-drawer-section-head{display:flex;align-items:center;justify-content:space-between;gap:8px;}',
      '.dshcb-drawer-section-head strong{font-size:12.5px;font-weight:650;}',
      '.dshcb-mcp-row{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:8px 10px;border:1px solid var(--cb-line);border-radius:11px;font-size:12px;}',
      '.dshcb-mcp-status{flex:none;width:8px;height:8px;border-radius:50%;background:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-mcp-status[data-status="ready"]{background:var(--cb-success);box-shadow:0 0 0 3px color-mix(in srgb,var(--cb-success) 16%,transparent);}',
      '.dshcb-mcp-status[data-status="error"]{background:var(--cb-error);box-shadow:0 0 0 3px color-mix(in srgb,var(--cb-error) 16%,transparent);}',
      '.dshcb-mcp-name{font-weight:600;min-width:0;overflow-wrap:anywhere;}',
      '.dshcb-mcp-state{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-mcp-meta{margin-inline-start:auto;font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));white-space:nowrap;}',
      '.dshcb-mcp-auth{flex-basis:100%;font-size:10.5px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-mcp-empty{font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));padding:4px 1px;}',
      '.dshcb-mcp-empty[data-tone="error"]{color:var(--cb-error);}',
      '@keyframes dshcb-caret{0%,100%{opacity:1}50%{opacity:.15}}',
      '@keyframes dshcb-shimmer{0%{background-position:100% 0}100%{background-position:-100% 0}}',
      '@keyframes dshcb-shimmer-pulse{0%,100%{opacity:.4}50%{opacity:1}}',
      '.dshcb-message[data-user="false"]{display:flex;flex-direction:column;gap:2px;max-width:100%;white-space:normal;}',
      '.dshcb-message[data-user="true"]{align-self:flex-end;max-width:82%;padding:9px 13px;border-radius:16px 16px 4px 16px;background:var(--dsw-alias-bg-layer-2,color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent));border:1px solid var(--cb-line);box-shadow:none;}',
      '.dshcb-bubble{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.65;font-size:14px;}',
      '.dshcb-md{min-width:0;color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.7;overflow-wrap:anywhere;}',
      '.dshcb-md>*:last-child{margin-bottom:0;}',
      '.dshcb-md-p{margin:0 0 10px;white-space:pre-wrap;}',
      '.dshcb-md-heading{margin:14px 0 7px;font-weight:650;letter-spacing:-.01em;line-height:1.35;}',
      '.dshcb-md-heading[data-level="1"]{font-size:18px;}',
      '.dshcb-md-heading[data-level="2"]{font-size:16px;}',
      '.dshcb-md-heading[data-level="3"]{font-size:14.5px;}',
      '.dshcb-md-list{margin:0 0 10px;padding-inline-start:20px;}',
      '.dshcb-md-list li{margin:2px 0;}',
      '.dshcb-md-code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.92em;padding:1px 5px;border-radius:5px;background:var(--cb-surface-hi);border:1px solid var(--cb-line);}',
      '.dshcb-md-pre{margin:0 0 10px;padding:10px 12px;border-radius:10px;border:1px solid var(--cb-line);background:color-mix(in srgb,var(--cb-surface) 80%,transparent);overflow:auto;max-height:360px;}',
      '.dshcb-md-pre code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:1.55;white-space:pre;}',
      '.dshcb-md-quote{margin:0 0 10px;padding:2px 0 2px 11px;border-inline-start:3px solid var(--cb-line-strong);color:var(--dsw-alias-label-secondary);}',
      '.dshcb-md-rule{border:0;height:1px;background:var(--cb-line);margin:12px 0;}',
      '.dshcb-md-link{color:var(--cb-accent);text-decoration:underline;text-underline-offset:2px;}',
      '.dshcb-md[data-streaming="true"]>:last-child::after{content:"";display:inline-block;width:7px;height:15px;margin-inline-start:3px;vertical-align:-2px;border-radius:2px;background:var(--cb-accent);animation:dshcb-caret 1.05s steps(2,end) infinite;}',
      '.dshcb-shimmer{display:flex;flex-direction:column;gap:7px;margin-top:8px;}',
      '.dshcb-shimmer-line{display:block;height:9px;border-radius:6px;background:linear-gradient(90deg,var(--cb-surface) 25%,var(--cb-surface-hi) 37%,var(--cb-surface) 63%);background-size:400% 100%;animation:dshcb-shimmer 1.4s ease infinite;}',
      '.dshcb-waiting{display:flex;flex-direction:column;gap:4px;padding:12px 14px;border:1px solid var(--cb-line);border-radius:13px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 2%,transparent);}',
      '.dshcb-waiting-head{display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-secondary);}',
      '.dshcb-shimmer-dot{flex:none;width:8px;height:8px;border-radius:50%;background:var(--cb-accent);box-shadow:0 0 0 4px color-mix(in srgb,var(--cb-accent) 16%,transparent);animation:dshcb-shimmer-pulse 1.3s ease-in-out infinite;}',
      '.dshcb-waiting .dshcb-shimmer{margin-top:3px;}',
      '.dshcb-reasoning-title{display:inline-flex;align-items:center;gap:6px;}',
      '.dshcb-reasoning-meta{font-size:10.5px;font-weight:450;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-reasoning[data-running="true"]>summary{color:var(--cb-accent);}',
      '.dshcb-reasoning-body .dshcb-shimmer{display:flex;}',
      '.dshcb-tool{padding:9px 11px;}',
      '.dshcb-tool-title{margin-bottom:2px;}',
      '.dshcb-badge-auto{color:var(--cb-warn);border-color:color-mix(in srgb,var(--cb-warn) 34%,transparent);background:color-mix(in srgb,var(--cb-warn) 10%,transparent);}',
      '.dshcb-tool .dshcb-approve{font-size:11.5px;padding:4px 12px;border-radius:8px;}',
      '.dshcb-tool .dshcb-reject{font-size:11.5px;padding:4px 10px;border-radius:8px;}',
      '.dshcb-auto-approve{display:inline-flex;align-items:center;gap:8px;padding:3px 9px 3px 10px;border-radius:999px;border:1px solid var(--cb-line);background:var(--cb-surface);font-size:11px;font-weight:550;color:var(--dsw-alias-label-secondary);white-space:nowrap;}',
      '.dshcb-auto-approve[data-on="true"]{color:var(--cb-warn);border-color:color-mix(in srgb,var(--cb-warn) 40%,transparent);background:color-mix(in srgb,var(--cb-warn) 9%,transparent);}',
      '.dshcb-auto-approve-label{display:inline-flex;align-items:center;gap:5px;min-width:0;overflow:hidden;text-overflow:ellipsis;}',
      '.dshcb-switch{position:relative;flex:none;width:30px;height:17px;padding:0;border-radius:999px;border:1px solid var(--cb-line-strong);background:var(--cb-surface-hi);cursor:pointer;transition:background .15s ease,border-color .15s ease,opacity .15s ease;}',
      '.dshcb-switch[aria-checked="true"]{background:var(--cb-warn);border-color:transparent;}',
      '.dshcb-switch:disabled{opacity:.5;cursor:default;}',
      '.dshcb-switch:focus-visible{outline:2px solid var(--cb-accent);outline-offset:2px;}',
      '.dshcb-switch-thumb{position:absolute;top:1px;left:1px;width:13px;height:13px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.3);transition:transform .15s ease;}',
      '.dshcb-switch[aria-checked="true"] .dshcb-switch-thumb{transform:translateX(13px);}',
      '.dshcb-auto-approve-row{display:flex;margin:-4px 0 16px;}',
      '.dshcb-confirm-overlay .dshcb-modal[data-kind="autoApprove"]{border-color:color-mix(in srgb,var(--cb-warn) 40%,transparent);}',
      '.dshcb-feed-item{display:flex;flex-direction:column;min-width:0;}',
      '.dshcb-feed-item[data-history="true"]{animation:none;}',
      '.dshcb-history-loading{display:flex;align-items:center;justify-content:center;gap:8px;padding:7px 12px;font-size:11.5px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-history-loading .dshcb-dots{color:var(--cb-accent);}',
      '.dshcb-divider{display:flex;align-items:center;gap:10px;padding:2px 0;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));font-size:11px;line-height:1.45;text-align:center;white-space:pre-wrap;}',
      '.dshcb-divider::before,.dshcb-divider::after{content:"";flex:1;height:1px;background:var(--cb-line);}',
      '.dshcb-divider>span{flex:none;max-width:82%;overflow-wrap:anywhere;}',
      '.dshcb-review{border:1px solid color-mix(in srgb,var(--cb-accent) 26%,transparent);border-radius:14px;padding:12px 14px;margin-bottom:16px;font-size:12.5px;background:linear-gradient(180deg,color-mix(in srgb,var(--cb-accent) 7%,transparent),color-mix(in srgb,var(--cb-accent) 3%,transparent));}',
      '.dshcb-review[data-state="complete"]{border-color:color-mix(in srgb,var(--cb-success) 28%,transparent);background:color-mix(in srgb,var(--cb-success) 5%,transparent);}',
      '.dshcb-review-head{display:flex;align-items:center;gap:8px;min-width:0;font-weight:650;}',
      '.dshcb-review-head svg{flex:none;color:var(--cb-accent);}',
      '.dshcb-review[data-state="complete"] .dshcb-review-head svg{color:var(--cb-success);}',
      '.dshcb-review-head .dshcb-badge{margin-inline-start:auto;font-weight:550;}',
      '.dshcb-review-summary{margin:7px 0 0;color:var(--dsw-alias-label-secondary);line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere;}',
      '.dshcb-review-empty{margin:7px 0 0;color:var(--dsw-alias-label-secondary);}',
      '.dshcb-findings{display:flex;flex-direction:column;gap:8px;margin-top:9px;}',
      '.dshcb-finding{border:1px solid var(--cb-line);border-radius:11px;padding:9px 11px;background:var(--cb-surface);}',
      '.dshcb-finding-head{display:flex;align-items:center;gap:8px;min-width:0;}',
      '.dshcb-finding-head strong{flex:1;min-width:0;font-size:12.5px;font-weight:600;overflow-wrap:anywhere;}',
      '.dshcb-finding-priority{color:var(--cb-warn);border-color:color-mix(in srgb,var(--cb-warn) 34%,transparent);background:color-mix(in srgb,var(--cb-warn) 10%,transparent);text-transform:uppercase;}',
      '.dshcb-finding-priority[data-priority="p0"],.dshcb-finding-priority[data-priority="high"],.dshcb-finding-priority[data-priority="critical"]{color:var(--cb-error);border-color:color-mix(in srgb,var(--cb-error) 34%,transparent);background:color-mix(in srgb,var(--cb-error) 10%,transparent);}',
      '.dshcb-finding-body{margin:5px 0 0;color:var(--dsw-alias-label-secondary);line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere;}',
      '.dshcb-finding-path{display:block;margin-top:6px;font-family:var(--dsw-alias-font-mono,ui-monospace,SFMono-Regular,Menlo,monospace);font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));overflow-wrap:anywhere;}',
      '.dshcb-image-path{display:block;max-width:100%;margin-top:5px;font-family:var(--dsw-alias-font-mono,ui-monospace,SFMono-Regular,Menlo,monospace);font-size:10.5px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));overflow-wrap:anywhere;}',
      '.dshcb-image-row{display:flex;flex-direction:column;align-items:flex-end;gap:2px;}',
      '.dshcb-image-status{font-size:10px;color:var(--cb-accent);}',
      '.dshcb-image-placeholder[data-generated="true"]{border-style:solid;border-color:color-mix(in srgb,var(--cb-accent) 34%,transparent);color:var(--cb-accent);}',
      '.dshcb-attachment-icon{flex:none;width:34px;height:34px;border-radius:7px;display:grid;place-items:center;background:var(--cb-surface-hi);color:var(--dsw-alias-label-secondary);}',
      '.dshcb-goal-wrap{position:relative;display:inline-flex;min-width:0;}',
      '.dshcb-goal-chip{font:inherit;display:inline-flex;align-items:center;gap:4px;max-width:220px;padding:2px 8px;border-radius:999px;border:1px solid color-mix(in srgb,var(--cb-accent) 30%,transparent);background:var(--cb-soft);color:var(--cb-accent);font-size:10.5px;font-weight:650;cursor:pointer;white-space:nowrap;overflow:hidden;}',
      '.dshcb-goal-chip:hover{background:color-mix(in srgb,var(--cb-accent) 16%,transparent);}',
      '.dshcb-goal-chip:focus-visible{outline:2px solid var(--cb-accent);outline-offset:2px;}',
      '.dshcb-goal-chip-text{overflow:hidden;text-overflow:ellipsis;}',
      '.dshcb-goal-popover{position:absolute;top:calc(100% + 6px);left:0;z-index:7;width:min(330px,82vw);display:flex;flex-direction:column;gap:8px;padding:11px 12px;border:1px solid var(--cb-line-strong);border-radius:13px;background:var(--dsw-alias-bg-base,Canvas);box-shadow:0 16px 40px rgba(0,0,0,.28);animation:dshcb-in .16s ease;}',
      '.dshcb-goal-objective{font-size:12.5px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--dsw-alias-label-primary);}',
      '.dshcb-goal-meta{display:flex;flex-wrap:wrap;gap:5px 12px;font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}',
      '.dshcb-goal-meta strong{color:var(--dsw-alias-label-secondary);font-weight:600;}',
      '.dshcb-goal-popover .dshcb-actions{justify-content:flex-end;}',
      '.dshcb-settings-overlay{z-index:9;align-items:center;}',
      '.dshcb-settings-modal{width:min(520px,92%);}',
      '.dshcb-setting-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:11px 0;border-bottom:1px solid var(--cb-line);}',
      '.dshcb-setting-row:last-of-type{border-bottom:0;}',
      '.dshcb-setting-text{display:flex;flex-direction:column;gap:2px;min-width:0;}',
      '.dshcb-setting-label{font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-primary);}',
      '.dshcb-setting-help{font-size:11px;line-height:1.45;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));overflow-wrap:anywhere;}',
      '.dshcb-setting-help[data-tone="error"]{color:var(--cb-error);}',
      '.dshcb-setting-row .dshcb-select{max-width:230px;}',
      '.dshcb-header-menu-wrap{position:relative;display:inline-flex;}',
      '.dshcb-header-menu{position:absolute;top:calc(100% + 6px);right:0;z-index:7;display:flex;flex-direction:column;gap:2px;min-width:190px;padding:6px;border:1px solid var(--cb-line-strong);border-radius:12px;background:var(--dsw-alias-bg-base,Canvas);box-shadow:0 16px 40px rgba(0,0,0,.28);animation:dshcb-in .16s ease;}',
      '.dshcb-menu-item{display:flex;align-items:center;gap:8px;width:100%;padding:7px 9px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;text-align:left;cursor:pointer;}',
      '.dshcb-menu-item:hover:not(:disabled){background:var(--cb-soft);}',
      '.dshcb-menu-item:disabled{opacity:.5;cursor:default;}',
      '.dshcb-menu-item[data-danger="true"]{color:var(--cb-error);}',
      '.dshcb-menu-item svg{flex:none;color:var(--dsw-alias-label-secondary);}',
      '.dshcb-changes-chip{display:inline-flex;align-items:center;gap:5px;max-width:190px;padding:2px 8px;border-radius:999px;border:1px solid var(--cb-line);background:var(--cb-surface);color:var(--dsw-alias-label-secondary);font-size:11px;white-space:nowrap;overflow:hidden;}',
      '.dshcb-changes-chip strong{color:var(--dsw-alias-label-primary);font-weight:600;overflow:hidden;text-overflow:ellipsis;}',
      '.dshcb-changes-count{min-width:16px;padding:0 5px;border-radius:999px;background:var(--cb-soft);color:var(--cb-accent);font-size:10px;font-weight:650;text-align:center;}',
      '.dshcb-changes-group{display:flex;flex-direction:column;gap:2px;margin-top:8px;}',
      '.dshcb-changes-head{display:flex;align-items:center;gap:6px;font-size:10.5px;font-weight:650;color:var(--dsw-alias-label-secondary);text-transform:uppercase;letter-spacing:.04em;margin:6px 0 2px;}',
      '.dshcb-change-row{display:flex;align-items:center;gap:8px;width:100%;padding:5px 8px;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;text-align:left;cursor:pointer;}',
      '.dshcb-change-row:hover{background:var(--cb-surface);}',
      '.dshcb-change-row[data-selected="true"]{border-color:color-mix(in srgb,var(--cb-accent) 34%,transparent);background:var(--cb-soft);}',
      '.dshcb-change-status{flex:none;min-width:18px;padding:0 4px;border-radius:5px;background:var(--cb-surface-hi);color:var(--dsw-alias-label-secondary);font-family:var(--dsw-alias-font-mono,ui-monospace,Menlo,monospace);font-size:10px;text-align:center;}',
      '.dshcb-change-status[data-status="M"]{color:var(--cb-warn);}',
      '.dshcb-change-status[data-status="A"]{color:var(--cb-success);}',
      '.dshcb-change-status[data-status="D"]{color:var(--cb-error);}',
      '.dshcb-change-path{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--dsw-alias-font-mono,ui-monospace,Menlo,monospace);font-size:11px;}',
      '.dshcb-change-actions{display:flex;flex-wrap:wrap;gap:4px;padding:4px 2px;}',
      '.dshcb-drawer-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center;}',
      '.dshcb-patch{max-height:42vh;overflow:auto;margin:0;padding:10px;border:1px solid var(--cb-line);border-radius:10px;background:var(--cb-surface);color:var(--dsw-alias-label-primary);font-family:var(--dsw-alias-font-mono,ui-monospace,Menlo,monospace);font-size:11px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere;}',
      '.dshcb-worktree-row{display:flex;align-items:center;gap:8px;padding:7px 8px;border:1px solid var(--cb-line);border-radius:10px;background:var(--cb-surface);}',
      '.dshcb-worktree-row[data-current="true"]{border-color:color-mix(in srgb,var(--cb-success) 34%,transparent);}',
      '.dshcb-worktree-path{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--dsw-alias-font-mono,ui-monospace,Menlo,monospace);font-size:11px;}',
      '.dshcb-worktree-meta{display:flex;flex-wrap:wrap;gap:4px 8px;font-size:10.5px;color:var(--dsw-alias-label-secondary);}',
      '.dshcb-field{display:flex;flex-direction:column;gap:4px;font-size:11px;color:var(--dsw-alias-label-secondary);}',
      '.dshcb-field input,.dshcb-field textarea,.dshcb-field select{font:inherit;font-size:12px;padding:6px 8px;border-radius:8px;border:1px solid var(--cb-line);background:var(--dsw-alias-bg-base,Canvas);color:var(--dsw-alias-label-primary);}',
      '.dshcb-field textarea{resize:vertical;min-height:74px;}',
      '.dshcb-input-question{display:flex;flex-direction:column;gap:6px;padding:10px 0;border-bottom:1px solid var(--cb-line);}',
      '.dshcb-input-question:last-of-type{border-bottom:0;}',
      '.dshcb-input-header{font-size:10.5px;font-weight:650;text-transform:uppercase;letter-spacing:.04em;color:var(--dsw-alias-label-secondary);}',
      '.dshcb-input-question-text{font-size:12.5px;line-height:1.45;color:var(--dsw-alias-label-primary);}',
      '.dshcb-input-options{display:flex;flex-direction:column;gap:3px;}',
      '.dshcb-input-option{display:flex;align-items:flex-start;gap:7px;padding:5px 8px;border:1px solid var(--cb-line);border-radius:8px;font-size:12px;cursor:pointer;}',
      '.dshcb-input-option[data-selected="true"]{border-color:color-mix(in srgb,var(--cb-accent) 40%,transparent);background:var(--cb-soft);}',
      '.dshcb-input-option input{margin-top:2px;}',
      '.dshcb-input-option span{min-width:0;}',
      '.dshcb-input-option small{display:block;color:var(--dsw-alias-label-secondary);font-size:10.5px;}',
      '.dshcb-goal-editor{display:flex;flex-direction:column;gap:7px;}',
      '.dshcb-goal-editor .dshcb-field textarea{min-height:64px;}',
    ].join('\n') + `
      .dshcb{container:dsh-panel / inline-size;flex-direction:row;overflow:hidden;--panel:var(--dsw-alias-bg-base,Canvas);--fg:var(--dsw-alias-label-primary,CanvasText);--muted:var(--dsw-alias-label-secondary,GrayText);--hover:color-mix(in srgb,var(--fg) 7%,transparent)}
      .dshcb-main{display:flex;min-width:0;flex:1;flex-direction:column;container:dsh-chat / inline-size}
      .dshcb .dshcb-head{padding:8px 14px;min-height:50px;gap:8px;background:none;border:0}
      .dshcb-head .dshcb-brand,.dshcb-head .dshcb-meta{gap:3px}
      .dshcb-head .dshcb-btn{padding:6px 7px;border-radius:8px}
      .dshcb-head .dshcb-btn svg,.dshcb-nav .dshcb-btn svg{width:16px;height:16px}
      .dshcb-head .dshcb-identity{flex:1}
      .dshcb-head h1{font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
      .dshcb-head .dshcb-state[data-connected=true]{padding:5px;color:var(--cb-success);background:none;border:none;font-size:0;gap:0}
      .dshcb .dshcb-nav{display:flex;flex-direction:column;gap:4px;width:clamp(210px,21cqw,258px);background:color-mix(in srgb,var(--fg) 3%,var(--panel));border-right:1px solid var(--cb-line);padding:10px 9px;flex:none;min-height:0}
      .dshcb-nav-body{overflow:auto;flex:1;padding:0 2px}
      .dshcb-nav-top,.dshcb-nav-row,.dshcb-quick-field,.dshcb-find,.dshcb-code-head,.dshcb-message-actions,.dshcb-proposed,.dshcb-file-tag{display:flex;align-items:center;gap:6px}
      .dshcb-nav-top{justify-content:space-between}
      .dshcb-nav h3{margin:22px 10px 7px;color:var(--muted);font-size:12px;font-weight:500}
      .dshcb-nav .dshcb-btn,.dshcb-quick-results .dshcb-btn{padding:8px 9px;justify-content:flex-start;font-size:13px;font-weight:450;color:var(--fg);border:0;gap:9px;overflow:hidden;text-overflow:ellipsis}
      .dshcb-nav .dshcb-workspace-chip,.dshcb-nav .dshcb-project{width:100%;background:transparent;justify-content:flex-start;border:0;padding:8px 9px;font-size:13px}
      .dshcb-nav .dshcb-workspace-chip{font-weight:600}
      .dshcb-nav .dshcb-workspace-chip svg{width:15px;height:15px}
      .dshcb-nav-row{padding:0 4px 0 26px;height:34px;border-radius:8px;gap:0}
      .dshcb-nav-row:hover,.dshcb-nav-row[data-current=true],.dshcb-quick-results [data-current=true]{background:var(--hover)}
      .dshcb-nav-chat{flex:1;min-width:0;display:flex;align-items:center;justify-content:space-between;gap:5px;border:0;background:none;font:inherit;font-size:13px;color:var(--fg);text-align:left;cursor:pointer;padding:6px 2px}
      .dshcb-nav-chat span{white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
      .dshcb-nav-chat:disabled{cursor:default;color:var(--muted)}
      .dshcb-paused-count{flex:none;border-radius:8px;font-size:11px;padding:1px 6px;color:var(--muted);background:var(--hover);font-variant-numeric:tabular-nums}
      .dshcb-nav-row .dshcb-pin{padding:5px;color:var(--muted)}
      .dshcb-nav-row .dshcb-pin svg{width:13px;height:13px}
      .dshcb-pin[aria-pressed=false]{opacity:0}
      .dshcb-nav-row:is(:hover,:focus-within) .dshcb-pin{opacity:1}
      .dshcb-nav .dshcb-all{font-size:12px;color:var(--muted);margin:3px 0 8px 18px}
      .dshcb[data-nav=closed] .dshcb-nav,.dshcb-nav-shade{display:none}
      @container dsh-panel (min-width:900px){
        .dshcb:not([data-nav=closed]):not([data-review=true]) :is(.dshcb-toggle-nav,.dshcb-new-inline){display:none}
      }
      @container dsh-panel (max-width:899px){
        .dshcb .dshcb-nav{display:none}
        .dshcb[data-mobile=true] .dshcb-nav{display:flex;position:absolute;inset:0 auto 0 0;width:min(84%,288px);z-index:9}
        .dshcb .dshcb-nav-shade{display:block;position:absolute;inset:0 0 0 min(84%,288px);background:#0004;z-index:8}
      }
      .dshcb .dshcb-flow{width:min(100%,836px);padding:22px 24px 12px}
      .dshcb .dshcb-message{display:flex;flex-direction:column;min-width:0;max-width:100%;background:transparent;border:none;padding:0;margin:0}
      .dshcb .dshcb-message-user{align-items:flex-end}
      .dshcb .dshcb-bubble{max-width:85%;background:var(--hover);border-radius:18px;padding:10px 16px;color:var(--fg);overflow-wrap:anywhere}
      .dshcb .dshcb-md{font-size:15px;line-height:1.68}
      .dshcb .dshcb-message-actions{height:28px;margin:3px 0;gap:0;opacity:0;transition:opacity .12s}
      .dshcb-message:hover .dshcb-message-actions,.dshcb-message:focus-within .dshcb-message-actions,.dshcb-feed-item:last-child .dshcb-message-actions{opacity:1}
      @media(hover:none){.dshcb .dshcb-message-actions,.dshcb .dshcb-pin{opacity:1}}
      .dshcb-message-actions .dshcb-btn,.dshcb-copy{font-size:11px;padding:5px 6px}
      .dshcb-proposed,.dshcb-file-tag{font-size:12px;margin:6px 0;color:var(--muted)}
      .dshcb-code{border-radius:12px;border:1px solid var(--cb-line);overflow:hidden;margin:12px 0;background:color-mix(in srgb,var(--fg) 3%,transparent)}
      .dshcb-code-head{justify-content:space-between;font:12px ui-monospace,monospace;color:var(--muted);padding:4px 9px 2px 14px}
      .dshcb-code .dshcb-md-pre{background:none;border:none;padding:9px 14px 14px;margin:0}
      .dshcb .dshcb-footer{position:relative;background:transparent;padding:8px 22px 12px;border:0}
      .dshcb .dshcb-compose-box{border-radius:22px;border:1px solid var(--cb-line-strong);box-shadow:0 2px 10px #0000000c;background:var(--panel);padding:13px 12px 10px}
      .dshcb .dshcb-compose-box .dshcb-text{font-size:15px;padding-inline:5px;max-height:min(26vh,260px)}
      .dshcb .dshcb-send-btn{background:var(--fg);color:var(--panel);box-shadow:none}
      .dshcb .dshcb-send-btn:disabled{opacity:.3}
      .dshcb .dshcb-plan-mode{font-size:12px;padding:5px 8px;border-radius:12px}
      .dshcb-plan-mode[aria-pressed=true]{background:var(--cb-soft);color:var(--cb-accent)}
      .dshcb-bottom{display:flex;align-items:center;flex-wrap:wrap;gap:3px 12px;max-width:800px;margin:6px auto 0}
      .dshcb-bottom .dshcb-toolbar,.dshcb-bottom .dshcb-controls,.dshcb-bottom .dshcb-status{width:auto;gap:5px;flex-wrap:wrap;margin:0;padding:0;border:0;background:none}
      .dshcb-bottom .dshcb-status{margin-left:auto}
      .dshcb-bottom .dshcb-control-label,.dshcb-bottom .dshcb-toolbar-spacer{display:none}
      .dshcb-bottom :is(.dshcb-select,.dshcb-workspace-chip,.dshcb-btn,.dshcb-chip){font-size:11.5px;color:var(--muted);border:0;background:transparent;padding:5px}
      .dshcb-bottom .dshcb-select{padding-right:20px;max-width:165px}
      .dshcb-bottom .dshcb-control-workspace{order:-1}
      .dshcb-bottom .dshcb-workspace-chip{max-width:134px}
      .dshcb-bottom .dshcb-select:hover,.dshcb-bottom .dshcb-btn:hover{background:var(--hover)}
      .dshcb .dshcb-jump{position:absolute;bottom:100%;left:50%;transform:translateX(-50%);border-radius:50%;width:32px;height:32px;padding:0;box-shadow:0 2px 7px #0001;background:var(--panel);z-index:2}
      .dshcb-main[data-welcome=true] .dshcb-flow{justify-content:flex-end;align-items:center;padding-bottom:12px}
      .dshcb-main[data-welcome=true] .dshcb-empty{margin:auto 0 0;display:flex;align-items:center;flex-direction:column;gap:16px;padding:10px}
      .dshcb-main[data-welcome=true] .dshcb-empty h2{font-size:clamp(22px,4cqw,30px);font-weight:550}
      .dshcb-main[data-welcome=true] .dshcb-footer{flex:0 0 auto;margin-bottom:clamp(0px,calc(48vh - 156px),32vh)}
      .dshcb-main[data-welcome=true] .dshcb-suggestions{display:flex;justify-content:center;flex-wrap:wrap;gap:6px}
      .dshcb-empty .dshcb-suggestion{padding:6px 10px;border-radius:12px;background:transparent;font-size:12px}
      .dshcb .dshcb-quick{z-index:12;justify-content:center;align-items:flex-start;padding:clamp(20px,12vh,100px) 12px 12px}
      .dshcb-quick-box{width:min(540px,100%);max-height:85%;display:flex;flex-direction:column;overflow:hidden;border-radius:17px;background:var(--panel);border:1px solid var(--cb-line);box-shadow:0 18px 64px #0002}
      .dshcb-quick-field,.dshcb-find{padding:10px 16px;gap:8px;border-bottom:1px solid var(--cb-line);color:var(--muted)}
      .dshcb-quick-field input,.dshcb-find input{flex:1;min-width:0;font:inherit;color:var(--fg);outline:0;border:none;background:none}
      .dshcb-find{padding:4px 14px;font-size:13px}
      .dshcb-find .dshcb-btn{padding:5px}
      .dshcb-quick-results{padding:7px;overflow:auto}
      .dshcb-quick-results .dshcb-btn{width:100%;padding:10px}
      .dshcb-quick-results kbd{margin-left:auto;font:12px system-ui;color:var(--muted)}
      .dshcb-quick-results p{margin:5px 10px 9px}
      .dshcb-keys{padding:3px 10px 9px;margin:0}
      .dshcb-keys>div{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:38px;padding:6px 1px;font-size:13px}
      .dshcb-keys>div+div{border-top:1px solid var(--cb-line)}
      .dshcb-keys dt{overflow-wrap:anywhere}
      .dshcb-keys dd{margin:0;flex:none}
      .dshcb-keys kbd,.dshcb-decision kbd{font:12px system-ui;padding:2px 5px;border-radius:5px;border:1px solid var(--cb-line);background:var(--cb-soft)}
      .dshcb-decision:focus{outline:2px solid var(--cb-accent);outline-offset:3px;border-radius:7px}
      .dshcb-decision:not(:focus) kbd{display:none}
      .dshcb-decision kbd{font-size:11px;color:inherit;border-color:currentColor;background:transparent}
      .dshcb-table{overflow:auto;margin:10px 0 16px;border-radius:10px;border:1px solid var(--cb-line)}
      .dshcb-table table{border-collapse:collapse;font-size:13px;line-height:1.6;width:100%}
      .dshcb-table th,.dshcb-table td{padding:7px 12px;min-width:7em;vertical-align:top;overflow-wrap:anywhere}
      .dshcb-table th{background:var(--hover);font-weight:550}
      .dshcb-table td{border-top:1px solid var(--cb-line)}
      .dshcb .dshcb-head .dshcb-meta{min-width:0}
      .dshcb .dshcb-head .dshcb-changes-chip strong{max-width:16cqw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .dshcb-main .dshcb-message[data-user=true]{align-self:stretch;width:100%}
      .dshcb .dshcb-control-workspace .dshcb-workspace-chip{max-width:min(29cqw,134px)}
      .dshcb-main .dshcb-bottom .dshcb-controls{max-width:100%}
      .dshcb .dshcb-model-menu,.dshcb .dshcb-mention,.dshcb .dshcb-palette{max-height:min(300px,40vh)}
      .dshcb .dshcb-model-menu{max-width:calc(100cqw - 84px)}
      .dshcb-main[data-welcome=true] :is(.dshcb-model-menu,.dshcb-mention,.dshcb-palette){max-height:min(300px,30vh)}
      @media(prefers-reduced-motion:reduce){.dshcb *{animation:none!important;transition:none!important}}
      .dshcb-feed-item[data-match=true]{outline:2px solid var(--cb-accent);outline-offset:5px;border-radius:10px}
      .dshcb-review-pane .dshcb-drawer{width:min(600px,100%);min-width:0;box-shadow:none;padding:14px}
      .dshcb-review-pane .dshcb-drawer-scroll{min-width:0}
      .dshcb-review-pane .dshcb-drawer-actions .dshcb-input{flex:1 1 120px;min-width:0;margin:0;padding:6px 9px}
      .dshcb-change-list[data-preview=true]{flex:none;max-height:min(22vh,180px);overflow:auto;scroll-padding:4px}
      .dshcb-change-list .dshcb-changes-head{position:sticky;top:0;z-index:1;background:var(--panel);padding-block:3px}
      .dshcb-change-row{scroll-margin-block:25px 3px}
      .dshcb-change-title{display:flex;align-items:center;gap:4px;font-size:11px;color:var(--muted)}
      .dshcb-change-title strong{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--fg);font-size:12px}
      .dshcb-change-title .dshcb-btn{padding:5px}
      .dshcb-change-title .dshcb-previous svg{transform:rotate(180deg)}
      .dshcb-review-form{flex:none;display:grid;gap:8px;border-top:1px solid var(--cb-line);padding-top:10px}
      .dshcb-review-form .dshcb-select-wrap,.dshcb-review-form .dshcb-input,.dshcb-review-form .dshcb-select{min-width:0;width:100%;max-width:none;margin:0}
      .dshcb-review-form .dshcb-actions{justify-content:flex-end}
      .dshcb-review-form .dshcb-note{margin:0;font-size:12px}
      .dshcb-source-link{border:none;background:none;padding:0;display:inline;color:var(--cb-accent);font:inherit;cursor:pointer;overflow-wrap:anywhere;text-align:start;text-decoration:underline;text-decoration-color:color-mix(in srgb,currentColor 30%,transparent);text-underline-offset:3px}
      .dshcb-source-link:hover{text-decoration-color:currentColor}
      .dshcb-file-result{display:flex;gap:3px}
      .dshcb-file-result .dshcb-btn:first-child{flex:1;min-width:0;overflow-wrap:anywhere;white-space:normal;text-align:left}
      .dshcb-file-result .dshcb-btn:last-child{width:auto;color:var(--muted)}
      .dshcb .dshcb-files-pane .dshcb-drawer{padding:0;gap:0;overflow:hidden;container:dsh-files / inline-size;background:var(--panel)}
      .dshcb-project-head,.dshcb-source-head,.dshcb-source-search,.dshcb-source-foot,.dshcb-file-tabs,.dshcb-file-tabs>div{display:flex;align-items:center;min-width:0}
      .dshcb-project-head,.dshcb-source-head,.dshcb-source-search,.dshcb-file-tabs{flex:none;border-bottom:1px solid var(--cb-line)}
      .dshcb-project-head{gap:3px;min-height:50px;padding:8px 10px}
      .dshcb-project-spacer{flex:1}
      .dshcb-files-pane .dshcb-btn{padding:6px 7px;font-size:12.5px;font-weight:500;border:0;flex:none}
      .dshcb-project-head [aria-pressed=true],.dshcb-tree-btn[aria-expanded=true]{background:var(--hover);color:var(--fg)}
      .dshcb-file-tabs{gap:2px;position:relative;overflow-x:auto;padding:5px 8px;scrollbar-width:thin}
      .dshcb-file-tabs>div{flex:none;border-radius:7px;padding:0 4px 0 8px;gap:3px;color:var(--muted)}
      .dshcb-file-tabs>div[data-current=true]{background:var(--hover);color:var(--fg)}
      .dshcb-file-tabs button{font:inherit;font-size:12px;background:none;border:0;cursor:pointer;max-width:160px;color:inherit;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:5px 2px}
      .dshcb-file-tabs button+button{display:flex;align-items:center;padding:4px;border-radius:4px}
      .dshcb-file-tabs button+button:hover{background:var(--hover)}
      .dshcb-tree-scroll{flex:1;overflow:auto;min-height:0;padding:8px}
      .dshcb-tree-title{padding:8px;font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .dshcb-tree-row{display:flex;align-items:center;border:0;border-radius:7px;gap:6px;width:100%;background:none;color:var(--fg);cursor:pointer;font:inherit;font-size:13px;padding:6px 8px 6px calc(26px + 14px * var(--depth))}
      .dshcb-tree-row[data-folder=true]{padding-left:calc(8px + 14px * var(--depth))}
      .dshcb-tree-row:hover,.dshcb-source-row:hover{background:var(--hover)}
      .dshcb-tree-row svg{color:var(--muted);flex:none}
      .dshcb-tree-row[aria-expanded=true]>svg:first-child{transform:rotate(90deg)}
      .dshcb-tree-row>span,.dshcb-source-head>span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .dshcb-source-head,.dshcb-source-foot,.dshcb-source-search{padding:5px 12px;gap:7px;font-size:12px;color:var(--muted)}
      .dshcb-source-head>span,.dshcb-source-foot>span{flex:1}
      .dshcb-source{flex:1;min-height:0;display:flex;flex-direction:column}
      .dshcb-source-search input{flex:1;background:none;border:0;min-width:0;color:var(--fg);font:inherit;padding:5px}
      .dshcb-source-search input:focus-visible{outline:1px solid var(--cb-accent);border-radius:5px}
      .dshcb-source-search .dshcb-jump-line{flex:0 0 82px;border-left:1px solid var(--cb-line)}
      .dshcb-source-search .dshcb-btn{padding:3px}
      .dshcb-source-foot{border-top:1px solid var(--cb-line);min-height:42px}
      .dshcb-files-pane .dshcb-note{margin:10px 14px}
      .dshcb-source-lines{flex:1;min-height:0;overflow:auto;overflow-anchor:none;overscroll-behavior:contain;font:12px/var(--line-height) ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;tab-size:4}
      .dshcb-source-row{display:flex;height:var(--line-height);min-width:100%;width:max-content;padding-right:12px}
      .dshcb-source-row code{font:inherit;color:var(--fg);background:none;padding:0;white-space:pre}
      .dshcb-source-row>button{font:inherit;border:0;position:sticky;left:0;flex:none;cursor:pointer;text-align:right;color:var(--muted);padding:0 12px 0 6px;min-width:7ch;margin-right:10px;background:var(--panel);user-select:none}
      .dshcb-source-row>button:hover,.dshcb-source-row[data-selected=true]>button{color:var(--cb-accent)}
      .dshcb-source-row[data-selected=true]{background:color-mix(in srgb,var(--cb-accent) 14%,transparent)}
      .dshcb-source-row[data-hit=true]{box-shadow:inset 3px 0 var(--cb-warn);background:color-mix(in srgb,var(--cb-warn) 18%,transparent)}
      @container dsh-files (max-width:360px){
        .dshcb-project-head{gap:0;padding-inline:5px}
        .dshcb-source-search{gap:3px;padding-inline:6px}
        .dshcb-project-head .dshcb-btn{padding:6px}
      }
      @container dsh-panel (min-width:1060px){
        .dshcb[data-review=true] .dshcb-nav{display:none}
        .dshcb .dshcb-review-pane{position:static;flex:none;width:44%;z-index:auto;background:none;backdrop-filter:none}
        .dshcb-review-pane .dshcb-drawer{width:100%}
      }
      .dshcb-diff{border:1px solid var(--cb-line);border-radius:10px;overflow:hidden}
      .dshcb-diff .dshcb-patch{padding:0;margin:0;border:0;max-height:54vh;overflow:auto;font:12px/21px ui-monospace,SFMono-Regular,Menlo,monospace}
      .dshcb-line{display:flex;white-space:pre;min-width:100%;width:max-content;gap:10px;padding-right:10px}
      .dshcb-line[data-kind=added]{background:color-mix(in srgb,var(--cb-success) 14%,transparent)}
      .dshcb-line[data-kind=removed]{background:color-mix(in srgb,var(--cb-error) 12%,transparent)}
      .dshcb-line[data-kind=meta]{padding-left:8px;color:var(--muted);background:var(--cb-soft)}
      .dshcb-gutter{display:flex;position:sticky;left:0;background:var(--cb-surface);border:none;cursor:pointer;font:inherit;color:var(--muted);padding:0 5px}
      .dshcb-gutter span{width:4ch;text-align:right}
      .dshcb-gutter:hover{background:var(--cb-accent);color:white}
      .dshcb-diff{min-width:0;container:dsh-diff / inline-size}
      .dshcb-diff .dshcb-code-head{display:flex;align-items:center;gap:3px;flex-wrap:wrap;padding:5px 8px;border-bottom:1px solid var(--cb-line)}
      .dshcb-diff .dshcb-code-head .dshcb-btn{padding:5px 6px;line-height:1.1;border-radius:7px}
      .dshcb-diff .dshcb-code-head [aria-pressed=true],.dshcb .dshcb-notes-button{background:color-mix(in srgb,var(--cb-accent) 10%,transparent);color:var(--cb-accent)}
      .dshcb-line-stats{margin-right:auto;white-space:nowrap;font-variant-numeric:tabular-nums}
      .dshcb-diff .dshcb-patch{white-space:normal;overscroll-behavior:contain;tab-size:4}
      .dshcb-diff-body{min-width:100%}
      .dshcb-diff .dshcb-line{padding-right:8px;gap:8px;min-height:22px;align-items:flex-start}
      .dshcb-diff .dshcb-line code,.dshcb-hunk code{font:inherit;color:inherit;border:0;background:none;padding:0;white-space:inherit}
      .dshcb-diff[data-wrap=true] .dshcb-line{white-space:pre-wrap;overflow-wrap:anywhere;width:100%}
      .dshcb-diff[data-wrap=true] .dshcb-line code{min-width:0;overflow-wrap:anywhere;flex:1}
      .dshcb-line-controls{position:sticky;left:0;display:flex;align-items:center;background:var(--cb-surface);flex:none}
      .dshcb-line-controls .dshcb-gutter{position:static;font-size:11px;gap:4px;min-height:22px;align-items:center}
      .dshcb-line-controls .dshcb-gutter span{min-width:4ch;width:auto}
      .dshcb-add-note{display:grid;place-items:center;width:21px;height:21px;border:none;border-radius:5px;cursor:pointer;color:var(--muted);background:none;padding:0}
      .dshcb-line:hover .dshcb-add-note,.dshcb-add-note:focus-visible,.dshcb-add-note[data-commented=true]{color:white;background:var(--cb-accent)}
      .dshcb-hunk{position:sticky;left:0;display:flex;gap:8px;align-items:center;width:100%;max-width:100cqw;text-align:left;background:var(--cb-soft);color:var(--muted);font:inherit;border:0;padding:4px 9px;cursor:pointer}
      .dshcb-hunk code{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .dshcb-hunk:hover{color:var(--fg)}
      .dshcb-hunk[aria-expanded=true] svg{transform:rotate(90deg)}
      .dshcb-diff[data-split=true] .dshcb-diff-body{min-width:max(100%,420px)}
      .dshcb-diff[data-wrap=false] .dshcb-diff-body{width:max-content}
      .dshcb-diff-pair{display:grid;grid-template-columns:1fr 1fr}
      .dshcb-diff-pair>*+*{border-left:1px solid var(--cb-line)}
      .dshcb-diff-blank{background:var(--cb-soft)}
      .dshcb-diff[data-wrap=true] .dshcb-diff-pair{grid-template-columns:repeat(2,minmax(0,1fr))}
      .dshcb-file-note-count,.dshcb-viewed{display:inline-flex;gap:3px;align-items:center;color:var(--muted)}
      .dshcb-viewed{color:var(--cb-success)}
      .dshcb .dshcb-notes-button{padding:5px 10px;border-radius:9px;font-size:12px;gap:6px}
      .dshcb-compose-area>.dshcb-notes-button{margin:0 0 7px 3px}
      .dshcb-note-card{min-width:0;padding:9px 11px;border-radius:11px;border:1px solid var(--cb-line);background:var(--panel);font:13px/1.5 system-ui,sans-serif;color:var(--fg);overflow-wrap:anywhere}
      .dshcb-diff-cell>.dshcb-note-card{position:sticky;left:6px;margin:6px;max-width:calc(100cqw - 12px);box-shadow:0 2px 5px #00000008}
      .dshcb-diff[data-split=true] .dshcb-note-card{width:clamp(196px,calc(50cqw - 14px),520px)}
      .dshcb-note-title,.dshcb-note-actions{display:flex;align-items:center;gap:6px;min-width:0}
      .dshcb-note-title strong{flex:1;font-size:11.5px;color:var(--muted);font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .dshcb-note-actions{justify-content:flex-end;flex-wrap:wrap}
      .dshcb-note-actions>span{color:var(--muted);font-size:12px;flex:1}
      .dshcb-note-card .dshcb-btn{padding:5px 8px;font-size:12px}
      .dshcb-note-title .dshcb-btn{padding:4px}
      .dshcb-note-card p{margin:5px 0;white-space:pre-wrap}
      .dshcb-note-editor textarea{display:block;width:100%;min-height:58px;max-height:25vh;resize:vertical;margin:7px 0 8px;padding:8px 9px;border:1px solid var(--cb-line-strong);border-radius:8px;font:inherit;line-height:1.45;color:var(--fg);background:var(--panel)}
      .dshcb-note-editor textarea:focus-visible{outline:1px solid var(--cb-accent)}
      .dshcb-notes-overlay .dshcb-modal{width:min(580px,96%);padding:17px;gap:10px}
      .dshcb-notes-overlay .dshcb-note{margin:0}
      .dshcb-note-code{display:block;overflow:auto;white-space:pre;margin:6px 0;padding:7px 9px;background:var(--cb-soft);font:12px/1.6 ui-monospace,monospace;border-radius:6px}
      .dshcb-note-list{overflow:auto;overscroll-behavior:contain;display:grid;gap:10px}
      @container dsh-diff (max-width:370px){
        .dshcb-diff .dshcb-code-head{padding:4px;gap:1px}
        .dshcb-diff .dshcb-code-head .dshcb-btn{padding:5px}
        .dshcb-line-controls .dshcb-gutter span{min-width:3ch}
        .dshcb-line-stats{font-size:11px}
      }
      @container dsh-chat (max-width:630px){
        .dshcb .dshcb-head{padding:6px 9px;gap:4px}
        .dshcb-head .dshcb-btn{padding:6px}
        .dshcb-head .dshcb-changes-chip,.dshcb-head .dshcb-goal-chip-text{display:none}
        .dshcb .dshcb-footer,.dshcb .dshcb-flow{padding-inline:13px}
        .dshcb-bottom .dshcb-actions{display:none}
        .dshcb-bottom .dshcb-status{margin:0;flex-wrap:nowrap;overflow:auto}
        .dshcb-bottom .dshcb-select,.dshcb-bottom .dshcb-workspace-chip{max-width:29cqw}
        .dshcb .dshcb-model-chip{max-width:33cqw}
        .dshcb .dshcb-plan-mode{font-size:0;gap:0}
      }
      .dshcb .dshcb-queue{gap:0;border-radius:14px 14px 0 0;border:1px solid var(--cb-line);border-bottom:0;background:var(--cb-surface);margin:0 8px -12px;padding:5px 8px 17px;max-height:min(220px,27vh);overflow:auto}
      .dshcb .dshcb-queue+.dshcb-compose-box{position:relative}
      .dshcb .dshcb-queue-head,.dshcb-queue-actions,.dshcb-queue-edit,.dshcb-action-summary,.dshcb-progress{display:flex;gap:6px;align-items:center;min-width:0}
      .dshcb .dshcb-queue-head{padding:0 5px 2px;justify-content:space-between;position:sticky;top:-5px;background:var(--cb-surface);z-index:1}
      .dshcb .dshcb-queue-title{font-weight:500;letter-spacing:0;font-size:12px;text-transform:none;color:var(--muted)}
      .dshcb .dshcb-queue-chip{padding:5px;border:0;border-radius:7px;background:transparent;font-size:13px}
      .dshcb .dshcb-queue-chip:hover{background:var(--hover)}
      .dshcb .dshcb-queue-label{font-size:11px;color:var(--muted);font-weight:500;letter-spacing:0;text-transform:none}
      .dshcb-queue .dshcb-btn{font-size:11.5px;padding:4px 5px;font-weight:500}
      .dshcb-queue-actions{flex:none;gap:2px}
      .dshcb-queue-edit{flex:1}
      .dshcb-queue-edit textarea{flex:1;min-width:0;resize:vertical;font:inherit;border-radius:8px;border:1px solid var(--cb-line);background:var(--panel);color:var(--fg);padding:6px}
      .dshcb-progress{color:var(--muted);padding:5px 4px 8px;font-size:12px;gap:8px}
      .dshcb-progress>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .dshcb-progress>time{font-variant-numeric:tabular-nums;white-space:nowrap;margin-left:auto}
      .dshcb-progress .dshcb-btn{padding:4px 7px;flex:none}
      .dshcb-progress[data-attention=true]{padding:5px 9px;background:color-mix(in srgb,var(--cb-warn) 9%,transparent);border-radius:10px;margin:0 0 6px;color:var(--fg)}
      .dshcb .dshcb-tool[data-status=approval]{border-color:color-mix(in srgb,var(--cb-warn) 45%,var(--cb-line))}
      .dshcb-tool-summary-text{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;color:var(--muted);font-weight:400}
      .dshcb-action-summary{cursor:pointer;list-style:none;min-height:30px;color:var(--muted);font-size:12.5px;gap:8px}
      .dshcb-action-summary::-webkit-details-marker{display:none}
      .dshcb-action-summary:hover{color:var(--fg)}
      .dshcb-action-summary>span{font-variant-numeric:tabular-nums}
      .dshcb-action-stack[open]>.dshcb-action-summary>svg:first-child{transform:rotate(90deg)}
      .dshcb-action-stack>.dshcb-feed-item{margin:5px 0 5px 6px;padding-left:14px;border-left:1px solid var(--cb-line)}
      .dshcb-turn-patch{border:1px solid var(--cb-line);border-radius:13px;overflow:hidden;min-width:0}
      .dshcb-patch-row{display:flex;align-items:center;gap:8px;width:100%;background:transparent;border:0;color:var(--fg);padding:10px 13px;font:inherit;font-size:13px;text-align:left;cursor:pointer}
      .dshcb-patch-row:hover,.dshcb-patch-row[aria-expanded=true]{background:var(--hover)}
      .dshcb-patch-row[aria-expanded=true]>svg:last-child{transform:rotate(90deg)}
      .dshcb-patch-row>span:first-of-type{flex:1;min-width:0;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
      .dshcb-patch-row>span[data-lines]{font:12px ui-monospace,monospace}
      .dshcb-patch-row>span[data-lines=add]{color:var(--cb-success)}
      .dshcb-patch-row>span[data-lines=remove]{color:var(--cb-error)}
      .dshcb-patch-files{max-height:52vh;overflow:auto}
      .dshcb-patch-files .dshcb-patch-row{font-size:12.5px;color:var(--muted);border-top:1px solid var(--cb-line)}
      .dshcb-patch-files .dshcb-diff{border:0;border-radius:0}
      .dshcb .dshcb-compose-tools .dshcb-tool-toggle{width:auto;gap:5px;padding-inline:8px;font-size:12px}
      @container dsh-chat (max-width:490px){
        .dshcb .dshcb-compose-tools .dshcb-tool-toggle{font-size:0;gap:0;padding-inline:4px}
        .dshcb .dshcb-queue-label,.dshcb .dshcb-tool-summary-text{display:none}
        .dshcb .dshcb-queue{margin-inline:3px}
      }
    `;

    const terminalGlyph = 'M4.5 8h12a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2h-12a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Zm1.5 4 2.5 2.5L6 17m5.5 0H15M16 4a6 6 0 0 1 5 5m-5-2a3 3 0 0 1 2 2';
    const iconPaths = {
      comment: 'M6 4h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H9l-5 3V7a3 3 0 0 1 2-3Zm2 5h9m-9 4h6',
      wrap: 'M4 6h16M4 11h12a3.5 3.5 0 0 1 0 7h-4m3-3-3 3 3 3M4 18h4',
      columns: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm7 0v16',
      sidebar: 'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM9 4v16',
      pin: 'M14 3l7 7-3 1-4 4-1 5-9-9 5-1 4-4 1-3ZM9 15l-6 6',
      copy: 'M9 9h11v12H9zM15 6V3H4v12h2',
      down: 'M12 4v16M5 13l7 7 7-7',
      list: 'M9 6h11M9 12h11M9 18h11M3 6l1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2',
      clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
      plus: 'M12 5v14M5 12h14',
      refresh: 'M20 12a8 8 0 1 1-2.6-5.9M20 4v4.2h-4.2',
      close: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
      send: 'M5 12h13M12.5 5l6.5 7-6.5 7',
      stop: 'M8 8h8v8H8z',
      spark: 'M12 3.5l1.9 5.4 5.6 1.9-5.6 1.9L12 18.1l-1.9-5.4-5.6-1.9 5.6-1.9L12 3.5Z',
      search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5.5 12.5L21 21',
      terminal: 'M4 5h16v14H4zM7.5 10l2.5 2-2.5 2M13 14h4',
      file: 'M7 3h7l3 3v15H7zM14 3v3h3',
      globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3.5 12h17M12 3c2.4 2.6 3.6 5.6 3.6 9s-1.2 6.4-3.6 9c-2.4-2.6-3.6-5.6-3.6-9S9.6 5.6 12 3Z',
      edit: 'M4.5 19.5h4L19.5 8.5l-4-4L4.5 15.5v4ZM14 6l4 4',
      git: 'M12 4v16M7 8l5-4 5 4M7 8v9l5 3 5-3V8',
      chevron: 'M9 6l6 6-6 6',
      check: 'M5 12.5l4.5 4.5L19 7.5',
      attach: 'M20 11.5 12.5 19a5 5 0 0 1-7-7l8-8a3.5 3.5 0 0 1 5 5l-8 8a1.8 1.8 0 0 1-2.5-2.5l7-7',
      image: 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M9.5 9.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
      info: 'M12 8.2v.1M12 11v5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
      more: 'M6 12h.01M12 12h.01M18 12h.01',
      archive: 'M4 7h16v13H4zM4 7V4h16v3M10 12h4',
      trash: 'M5 7h14M9 7V5h6v2M7 7l1 13h8l1-13M10 11v6M14 11v6',
      fork: 'M6 6a2 2 0 1 0 .01 0ZM18 4a2 2 0 1 0 .01 0ZM6 8v7a4 4 0 0 0 4 4h2M18 6v4a4 4 0 0 1-4 4h-2',
      warn: 'M12 3 22 20H2L12 3ZM12 9v5M12 17.5h.01',
      signal: 'M4 17v3M8 13v7M12 9v11M16 5v15',
      shield: 'M12 3 5 6v5c0 4.6 3 7.6 7 9 4-1.4 7-4.4 7-9V6l-7-3ZM9.5 12l1.8 1.8L15 10',
      arrowUp: 'M12 19V5M5.5 11.5 12 5l6.5 6.5',
      hand: 'M7.5 12V5.8a1.3 1.3 0 0 1 2.6 0V11m0-6.5a1.3 1.3 0 0 1 2.6 0V11m0-5.2a1.3 1.3 0 0 1 2.6 0v6.4l1.9-1.6a1.4 1.4 0 0 1 2.2 1.1v3.2A6.5 6.5 0 0 1 12.9 21h-2.4a6 6 0 0 1-3.9-1.5L3.5 16.6a1.4 1.4 0 0 1 2-2l2 2',
      settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5a7.6 7.6 0 0 0-2.6 1.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 2.6-1.5l2.4 1 2-3.4-2-1.6Z',
      branch: 'M6 4v10a4 4 0 0 0 4 4h4M6 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm0-8a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
      folder: 'M3.5 6.5A1.5 1.5 0 0 1 5 5h4l2 2.5h8A1.5 1.5 0 0 1 20.5 9v8.5A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5v-11Z',
    };
    const toolIcons = {
      local_git_status: 'git', local_list_files: 'file', local_read_file: 'file',
      local_run_tests: 'terminal', local_run_command: 'terminal', native_command: 'terminal',
      native_file_change: 'edit', web_search: 'globe', apply_patch: 'edit',
    };
    const openaiMark = 'M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z';
    function BrandMark({ className, size = 21 } = {}) {
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor', className,
        'aria-hidden': true,
      }, h('path', { d: openaiMark }));
    }

    function Icon({ className, size = 21, name } = {}) {
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'none', className,
        stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true,
      }, h('path', { d: (name && iconPaths[name]) || terminalGlyph }));
    }

    function glyph(name, size = 14) {
      return h(Icon, { name, size });
    }

    function button(text, props = {}, primary = false, solid = false) {
      const { icon, className, children, ...rest } = props;
      const classes = ['dshcb-btn', primary ? 'dshcb-primary' : '', solid ? 'dshcb-solid' : '', className || '']
        .filter(Boolean).join(' ');
      const content = [];
      if (icon) content.push(glyph(icon));
      if (text) content.push(text);
      if (children) content.push(children);
      return h('button', { type: 'button', className: classes, ...rest }, ...content);
    }

    function remainingQuota(entry) {
      const used = entry?.usedPercent;
      if (!Number.isFinite(used)) return null;
      return Math.max(0, Math.min(100, 100 - used));
    }

    function meter(label, percent) {
      const value = Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : null;
      // Remaining quota: a low value is the alarming one.
      const tone = value === null ? undefined : value <= 10 ? 'high' : value <= 30 ? 'warn' : undefined;
      return h('span', { className: 'dshcb-meter', title: label },
        h('span', null, label),
        h('span', { className: 'dshcb-meter-track', 'aria-hidden': true },
          h('span', { className: 'dshcb-meter-fill', 'data-tone': tone, style: { width: (value ?? 0) + '%' } })),
        h('span', { className: 'dshcb-meter-value' }, value === null ? '\u2014' : Math.round(value) + '%'));
    }

    function errorText(t, error) {
      if (!error) return '';
      const code = error.code;
      if (typeof code === 'string' && Object.hasOwn(en, code) && code !== 'operation_failed') {
        const text = t(code);
        // Codex errors carry the actionable reason (missing rollout, expired login, ...);
        // keep the friendly summary but never hide the host detail.
        // Codex/SSH failures carry the actionable reason (missing rollout, expired login,
        // unreachable host); keep the localized summary but never hide that detail.
        const detailCodes = ['codex_error', 'codex_warning', 'turn_failed', 'connect_failed',
          'ssh_failed', 'ssh_disconnected', 'probe_failed'];
        const detail = typeof error.detail === 'string' ? error.detail.trim() : '';
        if (detail && detailCodes.includes(code) && detail !== text) return text + ' ' + detail;
        return text;
      }
      return error.detail || t('operation_failed');
    }

    function fill(text, values) {
      return String(text).replace(/\{(\w+)\}/g, (match, key) => {
        const value = values[key];
        return value === undefined || value === null ? match : String(value);
      });
    }

    function formatBytes(size) {
      if (!Number.isFinite(size) || size <= 0) return '';
      if (size >= 1024 * 1024) return (size / (1024 * 1024)).toFixed(1).replace(/\.0$/, '') + ' MB';
      if (size >= 1024) return Math.round(size / 1024) + ' KB';
      return Math.round(size) + ' B';
    }

    function displayVersion(version) {
      const text = typeof version === 'string' ? version.trim() : '';
      if (!text) return '\u2014';
      return text.replace(/^codex(?:-cli)?\s+/i, '');
    }

    function labelFor(t, labels, value) {
      return labels[value] ? t(labels[value]) : (value || '\u2014');
    }

    function projectLocation(raw, workspace) {
      if (!workspace || !raw) return null;
      let path = raw.replace(/\\/g, '/');
      const location = /(?:#L(\d+)(?:-L?(\d+))?|:(\d+)(?::\d+|-(\d+))?)$/i.exec(path);
      if (location) path = path.slice(0, location.index);
      const root = workspace.replace(/\\/g, '/').replace(/\/?$/, '/');
      const absolute = /^[A-Za-z]:\//.test(root)
        ? path.toLowerCase().startsWith(root.toLowerCase()) : path.startsWith(root);
      if (absolute) path = path.slice(root.length);
      path = path.replace(/^\.\//, '');
      if (!path || path.startsWith('/') || path.endsWith('/') || /[\x00-\x1f:?#]/.test(path)
        || path.split('/').some(part => !part || part === '..' || part === '.')) return null;
      const line = Number(location?.[1] || location?.[3]) || null;
      return { path, line, end: Number(location?.[2] || location?.[4]) || line };
    }

    function sourceLink(label, href, files, key) {
      const target = files && projectLocation(href, files.workspace);
      if (!target) return null;
      return h('button', {
        key, type: 'button', className: 'dshcb-source-link',
        title: target.path + (target.line ? ':' + target.line : ''),
        onClick: () => files.open(target),
      }, label);
    }

    function safeMarkdownLink(label, href, files, key) {
      const url = String(href ?? '').trim();
      if (!/^https?:\/\/[^\s]+$/i.test(url)) {
        // A workspace link is a local preview action, never a browser navigation.
        try { return sourceLink(label, decodeURIComponent(url), files, key) || label; }
        catch { return label; }
      }
      return h('a', {
        key, className: 'dshcb-md-link', href: url, target: '_blank', rel: 'noreferrer noopener',
      }, label);
    }

    function inlineMarkdown(text, files, depth = 0) {
      const value = String(text ?? '');
      const nodes = [];
      let index = 0;
      const tokenPattern = /`[^`\n]+`|\*\*[^*\n]+\*\*|~~[^~\n]+~~|\*[^*\n]+\*|\[[^\]\n]+\]\([^)\s]+\)/;
      const pushText = chunk => {
        if (!chunk) return;
        chunk.split('\n').forEach((part, partIndex) => {
          if (partIndex) nodes.push(h('br', { key: 'md-br-' + nodes.length }));
          if (part) nodes.push(part);
        });
      };
      while (index < value.length) {
        const rest = value.slice(index);
        const match = depth < 4 ? tokenPattern.exec(rest) : null;
        if (!match) {
          pushText(rest);
          break;
        }
        if (match.index > 0) pushText(rest.slice(0, match.index));
        const token = match[0];
        if (token.startsWith('`')) {
          const raw = token.slice(1, -1);
          const key = 'md-code-' + nodes.length;
          const code = h('code', { key, className: 'dshcb-md-code' }, raw);
          const located = /[./\\].*(?:#L\d+(?:-L?\d+)?|:\d+(?:[:-]\d+)?)$/i.test(raw);
          nodes.push((located && sourceLink(code, raw, files, key)) || code);
        } else if (token.startsWith('**')) {
          nodes.push(h('strong', { key: 'md-strong-' + nodes.length }, inlineMarkdown(token.slice(2, -2), files, depth + 1)));
        } else if (token.startsWith('~~')) {
          nodes.push(h('del', { key: 'md-del-' + nodes.length }, inlineMarkdown(token.slice(2, -2), files, depth + 1)));
        } else if (token.startsWith('*')) {
          nodes.push(h('em', { key: 'md-em-' + nodes.length }, inlineMarkdown(token.slice(1, -1), files, depth + 1)));
        } else {
          const link = /^\[([^\]\n]+)\]\(([^)\s]+)\)$/.exec(token);
          nodes.push(link ? safeMarkdownLink(link[1], link[2], files, 'md-link-' + nodes.length) : token);
        }
        index += match.index + token.length;
      }
      return nodes;
    }

    function CopyButton({ text, t, label }) {
      const [status, setStatus] = useState('');
      const timer = useRef(null);
      useEffect(() => () => clearTimeout(timer.current), []);
      const copy = async () => {
        try {
          await navigator.clipboard.writeText(text);
          setStatus('copiedText');
        } catch { setStatus('failedCopy'); }
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setStatus(''), 1800);
      };
      return button(status ? t(status) : null, {
        className: 'dshcb-ghost dshcb-copy', icon: status === 'copiedText' ? 'check' : 'copy',
        title: t(label), 'aria-label': t(status || label), onClick: copy,
      });
    }

    function tableCells(line) {
      const clean = line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '');
      // Leave escaped pipes and pipes inside inline code in the same cell.
      const tokens = clean.match(/\\.|`[^`]*`|[^\\|\x60]+|./g) ?? [];
      const cells = [''];
      for (const token of tokens) {
        if (token === '|') cells.push('');
        else cells[cells.length - 1] += token === '\\|' ? '|' : token;
      }
      return cells.map(cell => cell.trim());
    }

    function tableHeader(lines, index) {
      if (!lines[index]?.includes('|') || !lines[index + 1]?.includes('|')) return null;
      const rule = tableCells(lines[index + 1]);
      if (!rule.length || rule.length > 40 || !rule.every(value => /^:?-+:?$/.test(value))) return null;
      const headings = tableCells(lines[index]);
      if (headings.length !== rule.length) return null;
      const align = rule.map(value => value.endsWith(':') ? value.startsWith(':') ? 'center' : 'right' : 'left');
      return { headings, align };
    }

    function markdownBlocks(text, t, files) {
      const inline = value => inlineMarkdown(value, files);
      const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
      const blocks = [];
      let index = 0;
      const nextKey = prefix => 'md-' + prefix + '-' + blocks.length;
      const blockStart = line => /^\s*```/.test(line) || /^#{1,6}\s+/.test(line) || /^\s*>\s?/.test(line)
        || /^\s*([-*+]|\d+[.)])\s+/.test(line) || /^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line);
      while (index < lines.length) {
        const line = lines[index];
        if (!line.trim()) {
          index += 1;
          continue;
        }
        const fence = /^\s*```\s*([\w.+#-]*)\s*$/.exec(line);
        if (fence) {
          const code = [];
          index += 1;
          while (index < lines.length && !/^\s*```\s*$/.test(lines[index])) {
            code.push(lines[index]);
            index += 1;
          }
          if (index < lines.length) index += 1;
          const value = code.join('\n');
          blocks.push(h('div', { key: nextKey('pre'), className: 'dshcb-code' },
            h('div', { className: 'dshcb-code-head' }, fence[1] || '',
              t && h(CopyButton, { text: value, t, label: 'copyCode' })),
            h('pre', { className: 'dshcb-md-pre', 'data-lang': fence[1] || undefined },
              h('code', null, value))));
          continue;
        }
        const table = tableHeader(lines, index);
        if (table) {
          const row = (values, tag, key) => h('tr', { key }, table.align.map((textAlign, column) =>
            h(tag, { key: column, style: { textAlign } }, inline(values[column] ?? ''))));
          const rows = [];
          index += 2;
          while (lines[index]?.includes('|') && !blockStart(lines[index])) {
            const values = tableCells(lines[index]);
            if (values.length > table.align.length) break;
            rows.push(row(values, 'td', index++));
          }
          blocks.push(h('div', { key: nextKey('table'), className: 'dshcb-table' },
            h('table', null, h('thead', null, row(table.headings, 'th', 'heading')), h('tbody', null, rows))));
          continue;
        }
        const heading = /^(#{1,6})\s+(.*)$/.exec(line);
        if (heading) {
          blocks.push(h('div', {
            key: nextKey('heading'), className: 'dshcb-md-heading',
            'data-level': String(Math.min(3, heading[1].length)),
          }, inline(heading[2].trim())));
          index += 1;
          continue;
        }
        if (/^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
          blocks.push(h('hr', { key: nextKey('rule'), className: 'dshcb-md-rule' }));
          index += 1;
          continue;
        }
        if (/^\s*>\s?/.test(line)) {
          const quote = [];
          while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
            quote.push(lines[index].replace(/^\s*>\s?/, ''));
            index += 1;
          }
          blocks.push(h('blockquote', { key: nextKey('quote'), className: 'dshcb-md-quote' },
            inline(quote.join('\n'))));
          continue;
        }
        if (/^\s*[-*+]\s+/.test(line)) {
          const items = [];
          while (index < lines.length && /^\s*[-*+]\s+/.test(lines[index])) {
            items.push(h('li', { key: 'md-li-' + items.length },
              inline(lines[index].replace(/^\s*[-*+]\s+/, ''))));
            index += 1;
          }
          blocks.push(h('ul', { key: nextKey('list'), className: 'dshcb-md-list' }, items));
          continue;
        }
        if (/^\s*\d+[.)]\s+/.test(line)) {
          const items = [];
          while (index < lines.length && /^\s*\d+[.)]\s+/.test(lines[index])) {
            items.push(h('li', { key: 'md-li-' + items.length },
              inline(lines[index].replace(/^\s*\d+[.)]\s+/, ''))));
            index += 1;
          }
          blocks.push(h('ol', { key: nextKey('list'), className: 'dshcb-md-list' }, items));
          continue;
        }
        const paragraph = [line];
        index += 1;
        while (index < lines.length && lines[index].trim() && !blockStart(lines[index]) && !tableHeader(lines, index)) {
          paragraph.push(lines[index]);
          index += 1;
        }
        blocks.push(h('p', { key: nextKey('paragraph'), className: 'dshcb-md-p' },
          inline(paragraph.join('\n'))));
      }
      return blocks;
    }

    function shimmerRows(rows = 3) {
      return h('div', { className: 'dshcb-shimmer', 'aria-hidden': true },
        Array.from({ length: rows }, (_, index) => h('span', {
          key: 'shimmer-' + index, className: 'dshcb-shimmer-line',
          style: { width: (92 - index * 18) + '%' },
        })));
    }

    function readStoredDraft(key) {
      try {
        if (typeof localStorage === 'undefined' || !localStorage) return '';
        const text = localStorage.getItem(key);
        return typeof text === 'string' ? text : '';
      } catch {
        return '';
      }
    }

    function writeStoredDraft(key, text) {
      try {
        if (typeof localStorage === 'undefined' || !localStorage) return;
        if (text) localStorage.setItem(key, text);
        else localStorage.removeItem(key);
      } catch {
        // Draft persistence is best effort.
      }
    }

    function quoteMentionPath(value) {
      const text = String(value ?? '');
      return /\s/.test(text) ? '"' + text.replace(/"/g, '') + '"' : text;
    }

    function shortEffortLabel(value) {
      const text = String(value ?? '');
      return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
    }

    function defaultClientSettings() {
      return { sendShortcut: 'enter', followUpDefault: 'queue', notifications: false };
    }

    function normalizeClientSettings(value) {
      const source = value && typeof value === 'object' ? value : {};
      const defaults = defaultClientSettings();
      return {
        sendShortcut: source.sendShortcut === 'cmdEnter' ? 'cmdEnter' : defaults.sendShortcut,
        followUpDefault: source.followUpDefault === 'steer' ? 'steer' : defaults.followUpDefault,
        notifications: source.notifications === true,
      };
    }

    let clientSettingsCache = null;
    function readClientSettings() {
      if (clientSettingsCache) return { ...clientSettingsCache };
      let stored = null;
      try {
        if (typeof localStorage !== 'undefined' && localStorage) {
          const raw = localStorage.getItem(CLIENT_SETTINGS_KEY);
          if (raw) stored = JSON.parse(raw);
        }
      } catch {
        // Corrupt or unavailable storage falls back to defaults.
        stored = null;
      }
      clientSettingsCache = normalizeClientSettings(stored);
      return { ...clientSettingsCache };
    }

    function writeClientSettings(value) {
      const next = normalizeClientSettings(value);
      clientSettingsCache = next;
      try {
        if (typeof localStorage !== 'undefined' && localStorage) {
          localStorage.setItem(CLIENT_SETTINGS_KEY, JSON.stringify(next));
        }
      } catch {
        // Settings persistence is best effort, exactly like drafts.
      }
    }

    function currentNotificationPermission() {
      try {
        if (typeof Notification === 'undefined' || typeof Notification !== 'function'
          || typeof Notification.requestPermission !== 'function') return 'unsupported';
        const permission = typeof Notification.permission === 'string' ? Notification.permission : 'default';
        return permission === 'granted' || permission === 'denied' ? permission : 'default';
      } catch {
        return 'unsupported';
      }
    }

    function isTextFileCandidate(file) {
      const name = typeof file?.name === 'string' ? file.name.toLowerCase() : '';
      const type = typeof file?.type === 'string' ? file.type.toLowerCase() : '';
      if (type.startsWith('text/') || TEXT_MIME_TYPES.has(type)) return true;
      if (TEXT_FILE_NAMES.has(name)) return true;
      const dot = name.lastIndexOf('.');
      return dot > 0 && TEXT_EXTENSIONS.has(name.slice(dot + 1));
    }

    function looksBinaryText(text) {
      const value = typeof text === 'string' ? text : '';
      if (!value) return false;
      if (value.includes('\u0000')) return true;
      const sample = value.slice(0, 4096);
      let suspicious = 0;
      for (const character of sample) {
        const code = character.codePointAt(0);
        // Replacement characters and raw control bytes mean this is not a text file.
        if (code === 0xFFFD || (code < 32 && code !== 9 && code !== 10 && code !== 13)) suspicious += 1;
      }
      return sample.length > 0 && suspicious / sample.length > 0.02;
    }

    function readFileText(file) {
      return new Promise(resolve => {
        try {
          if (typeof file.text === 'function') {
            Promise.resolve(file.text()).then(
              value => resolve(typeof value === 'string' ? value : null),
              () => resolve(null),
            );
            return;
          }
          if (typeof FileReader !== 'function') {
            resolve(null);
            return;
          }
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
          reader.onerror = () => resolve(null);
          if (typeof reader.readAsText === 'function') reader.readAsText(file);
          else resolve(null);
        } catch {
          resolve(null);
        }
      });
    }

    function mentionKind(entry) {
      const kind = entry && typeof entry.kind === 'string' ? entry.kind : '';
      return MENTION_KIND_ORDER.includes(kind) ? kind : 'file';
    }

    function mentionOptionLabel(option) {
      const entry = option.entry ?? {};
      if (['skill', 'app', 'plugin', 'branch'].includes(option.kind)) {
        return typeof entry.name === 'string' && entry.name ? entry.name : String(entry.path ?? '');
      }
      const path = typeof entry.path === 'string' && entry.path
        ? entry.path : (typeof entry.name === 'string' ? entry.name : '');
      return path + (option.kind === 'dir' && path && !path.endsWith('/') ? '/' : '');
    }

    function mentionPrefix(kind) {
      if (kind === 'skill') return '$';
      if (['app', 'plugin', 'branch'].includes(kind)) return '@';
      return '';
    }

    function mentionInsertToken(option) {
      const entry = option.entry ?? {};
      const kind = option.kind;
      const name = typeof entry.name === 'string' ? entry.name : '';
      const raw = typeof entry.insert === 'string' ? entry.insert.trim() : '';
      if (kind === 'skill') return raw ? (raw.startsWith('$') ? raw : '$' + raw) : '$' + name;
      if (['app', 'plugin', 'branch'].includes(kind)) {
        return raw ? (raw.startsWith('@') ? raw : '@' + raw) : '@' + name;
      }
      let path = raw || (typeof entry.path === 'string' && entry.path ? entry.path : name);
      path = path.replace(/^@/, '');
      if (kind === 'dir' && path && !path.endsWith('/')) path += '/';
      if (path.length >= 2 && path.startsWith('"') && path.endsWith('"')) path = path.slice(1, -1);
      return '@' + quoteMentionPath(path);
    }

    function imageStatusLabel(t, status) {
      if (!status) return '';
      if (status === 'generating') return t('generating');
      const key = statusKeys[status];
      return key ? t(key) : String(status);
    }

    const FeedImage = memo(function FeedImage({ item, t, preview, onOpen }) {
      const generated = item.generated === true;
      const caption = item.name || (generated ? t('generatedImage') : t('image'));
      // The host persists image items without their data URL; live previews come from the
      // send response and are looked up by item id. Generated/viewed images only carry a path
      // on the Codex host, so they are never fetched from here (no broken cross-host images).
      const url = (typeof item.url === 'string' && item.url) || (typeof preview === 'string' ? preview : '');
      const path = typeof item.path === 'string' && item.path ? item.path : '';
      const status = imageStatusLabel(t, item.status);
      if (!url) {
        // Restored history shows a labelled chip instead of an <img> with an undefined source.
        const size = formatBytes(Number(item.size));
        const label = generated ? t('generatedImage') : caption;
        return h('div', { className: 'dshcb-image-row', 'data-generated': generated ? 'true' : 'false' },
          h('span', {
            className: 'dshcb-image-placeholder', title: path || caption,
            'data-generated': generated ? 'true' : 'false',
          },
          h(Icon, { name: generated ? 'spark' : 'image', size: 14 }),
          h('span', { className: 'dshcb-image-placeholder-name' }, label),
          size && h('span', { className: 'dshcb-image-placeholder-size' }, size),
          status && h('span', { className: 'dshcb-image-status' }, status)),
          path && h('code', { className: 'dshcb-image-path' }, path));
      }
      return h('div', { className: 'dshcb-image-row', 'data-generated': generated ? 'true' : 'false' },
        h('button', {
          type: 'button', className: 'dshcb-image-open', title: caption,
          'aria-label': t('image') + ': ' + caption,
          onClick: typeof onOpen === 'function' ? () => onOpen(url) : undefined,
        }, h('img', { className: 'dshcb-image-thumb', src: url, alt: caption })),
        path && h('code', { className: 'dshcb-image-path' }, path));
    });

    const FeedNotice = memo(function FeedNotice({ item, t }) {
      const kind = typeof item.notice === 'string' && item.notice
        ? item.notice : typeof item.code === 'string' ? item.code : '';
      const keyFor = {
        compaction: 'noticeCompaction', compacted: 'noticeCompacted', review: 'noticeReview',
        steer: 'noticeSteer', forked: 'noticeForked', codex_warning: 'noticeCodexWarning',
        reasoning_hidden: 'noticeReasoningHidden',
      }[kind];
      const raw = typeof item.text === 'string' ? item.text : '';
      const label = !keyFor ? raw
        : kind === 'codex_warning' && raw ? t(keyFor) + ' ' + raw
        : kind === 'reasoning_hidden' ? fill(t(keyFor), { tokens: raw })
        : t(keyFor);
      if (['compaction', 'compacted', 'review'].includes(kind)) {
        return h('div', {
          className: 'dshcb-divider', 'data-notice': kind, role: 'status',
        }, h('span', null, label));
      }
      if (!label) return null;
      return h('div', { className: 'dshcb-notice', role: 'status' },
        h(Icon, { name: 'info', size: 14 }), h('span', null, label));
    });

    const parsedOutputCache = new Map();
    function parseToolOutput(output) {
      if (!output || typeof output !== 'string') return null;
      if (parsedOutputCache.has(output)) return parsedOutputCache.get(output);
      let parsed = null;
      try { parsed = JSON.parse(output); } catch { parsed = null; }
      if (parsedOutputCache.size >= 256) parsedOutputCache.delete(parsedOutputCache.keys().next().value);
      parsedOutputCache.set(output, parsed);
      return parsed;
    }

    function formatCount(value) {
      if (!Number.isFinite(value)) return '—';
      if (value >= 1_000_000) return (value / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
      if (value >= 1_000) return (value / 1_000).toFixed(1).replace(/\.0$/, '') + 'k';
      return String(value);
    }

    function formatDuration(seconds) {
      if (!Number.isFinite(seconds) || seconds < 0) return '\u2014';
      const total = Math.round(seconds);
      const hours = Math.floor(total / 3600);
      const minutes = Math.floor((total % 3600) / 60);
      const secs = total % 60;
      if (hours > 0) return hours + 'h ' + minutes + 'm';
      if (minutes > 0) return minutes + 'm ' + secs + 's';
      return secs + 's';
    }

    function relativeTime(seconds) {
      if (!Number.isFinite(seconds)) return '';
      const minutes = Math.max(0, Math.round((Date.now() / 1000 - seconds) / 60));
      if (minutes < 1) return 'just now';
      if (minutes < 60) return minutes + 'm ago';
      const hours = Math.round(minutes / 60);
      if (hours < 24) return hours + 'h ago';
      return Math.round(hours / 24) + 'd ago';
    }

    function workspaceBasename(value) {
      const text = String(value ?? '').replace(/[\\/]+$/, '');
      const segments = text.split(/[\\/]/);
      return segments[segments.length - 1] || text || '/';
    }

    function isAbsoluteWorkspacePath(value) {
      return /^(?:[A-Za-z]:[\\/]|\\\\|\/)/.test(String(value ?? '').trim());
    }

    function lastUsedLabel(value) {
      return Number.isFinite(value) ? relativeTime(value / 1000) : '';
    }

    function ToolOutput({ output, value, t }) {
      if (!value || typeof value !== 'object') return h('pre', null, output);
      if (value?.code) return h('pre', null, errorText(t, value));
      if (Array.isArray(value?.entries)) {
        return h(React.Fragment, null,
          h('pre', null, value.entries.map(entry => entry.name + (entry.type === 'directory' ? '/' : '')).join('\n')),
          value.truncated && h('span', { className: 'dshcb-tool-label' }, t('truncated')));
      }
      if (typeof value?.text === 'string') {
        return h(React.Fragment, null, h('pre', null, value.text),
          value.truncated && h('span', { className: 'dshcb-tool-label' }, t('truncated')));
      }
      return h(React.Fragment, null,
        h('span', { className: 'dshcb-tool-label' }, t('exit') + ' ' + (value.exitCode ?? '—')),
        value?.stdout && h(React.Fragment, null, h('div', { className: 'dshcb-tool-label' }, t('stdout')), h('pre', null, value.stdout)),
        value?.stderr && h(React.Fragment, null, h('div', { className: 'dshcb-tool-label' }, t('stderr')), h('pre', null, value.stderr)),
        value?.truncated && h('span', { className: 'dshcb-tool-label' }, t('truncated')));
    }

    function LiveOutput({ output, t }) {
      const pane = useRef(null);
      const stickToEnd = useRef(true);
      useLayoutEffect(() => {
        const view = pane.current;
        if (view && stickToEnd.current) view.scrollTop = view.scrollHeight;
      }, [output.text]);
      return h('div', null,
        h('div', { className: 'dshcb-tool-label' }, t('liveOutput')),
        h('pre', { ref: pane, tabIndex: 0, 'aria-label': t('liveOutput'), onScroll: event => {
          const view = event.currentTarget;
          stickToEnd.current = view.scrollHeight - view.scrollTop - view.clientHeight < 24;
        } }, output.text),
        output.truncated && h('span', { className: 'dshcb-tool-label' }, t('truncated')));
    }

    function TurnElapsed({ startedAt, label }) {
      const [now, setNow] = useState(Date.now);
      useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
      }, []);
      const seconds = Math.floor(Math.max(0, now - startedAt) / 1000);
      return h('time', { title: label, dateTime: 'PT' + seconds + 'S' },
        Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'));
    }

    // Local display identity only. Keep the original excerpt in a comment instead
    // of retaining a copy of the full patch for every reviewed file.
    function diffRevision(patch) {
      let hash = 2166136261;
      for (let i = 0; i < patch.length; i++) hash = Math.imul(hash ^ patch.charCodeAt(i), 16777619);
      return patch.length + '-' + (hash >>> 0).toString(36);
    }

    function diffDocument(patch) {
      if (typeof patch !== 'string' || !patch) return null;
      let before = null;
      let after = null;
      let added = 0;
      let removed = 0;
      let hunk = null;
      const rows = patch.replace(/\n$/, '').split('\n').map((line, index) => {
        const header = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
        if (header) {
          before = Number(header[1]);
          after = Number(header[2]);
          hunk = index;
          return { index, kind: 'hunk', line, hunk };
        }
        if (line.startsWith('diff --git ')) hunk = before = after = null;
        if (before === null || !/^[ +\-]/.test(line)) return { index, kind: 'meta', line, hunk };
        const oldLine = line[0] === '+' ? null : before++;
        const newLine = line[0] === '-' ? null : after++;
        const kind = newLine === null ? 'removed' : oldLine === null ? 'added' : 'same';
        if (kind === 'added') added++;
        if (kind === 'removed') removed++;
        return { index, kind, line, oldLine, newLine, hunk };
      });
      return { rows, added, removed, patch, revision: diffRevision(patch) };
    }

    function pairedRows(rows) {
      const result = [];
      for (let i = 0; i < rows.length;) {
        const row = rows[i];
        if (row.kind === 'meta' || row.kind === 'hunk') { result.push(row); i++; continue; }
        if (row.kind === 'same') {
          result.push({ index: row.index, left: row, right: row });
          i++;
          continue;
        }
        const left = [];
        const right = [];
        while (rows[i]?.kind === 'removed') left.push(rows[i++]);
        while (rows[i]?.kind === 'added') right.push(rows[i++]);
        for (let j = 0; j < Math.max(left.length, right.length); j++) {
          result.push({ index: (left[j] ?? right[j]).index, left: left[j], right: right[j] });
        }
      }
      return result;
    }

    function reviewFileKey(origin, path) {
      return JSON.stringify([origin, path]);
    }

    function noteLocation(note, t) {
      const side = t(note.before ? 'lineBefore' : 'lineAfter');
      return note.path + ':' + note.line + ' · ' + t(note.origin) + ' · ' + side;
    }

    function reviewPrompt(notes, t) {
      return t('notesPrompt') + '\n\n' + notes.map((note, i) => {
        const label = (i + 1) + '. ' + noteLocation(note, t) + (note.earlier ? ' · ' + t('earlierRevision') : '');
        return label + '\n> ' + note.code + '\n' + note.text;
      }).join('\n\n');
    }

    // With core.quotePath enabled Git writes non-ASCII UTF-8 bytes in octal.
    function patchPath(value) {
      let path = value.split('\t', 1)[0];
      if (path.startsWith('"') && path.endsWith('"')) {
        path = path.slice(1, -1).replace(/(?:\\[0-7]{3})+|\\./g, sequence => {
          if (sequence.length === 2) {
            return ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', a: '\x07' })[sequence[1]] ?? sequence[1];
          }
          const bytes = sequence.replace(/\\([0-7]{3})/g, (_, code) => '%' + parseInt(code, 8).toString(16).padStart(2, '0'));
          try { return decodeURIComponent(bytes); } catch { return sequence; }
        });
      }
      return path.replace(/^[ab]\//, '');
    }

    // Turn patches come from Codex. They are independent of the Git working tree.
    function splitTurnPatch(patch) {
      if (typeof patch !== 'string' || !patch.trim()) return [];
      return patch.split(/^(?=diff --git )/m).filter(part => part.trim()).map(part => {
        let added = 0;
        let removed = 0;
        let path = '';
        let inHunk = false;
        for (const line of part.split('\n')) {
          if (line.startsWith('@@ ')) { inHunk = true; continue; }
          if (!inHunk) {
            const header = /^(?:---|\+\+\+) (.+)$/.exec(line);
            if (header && header[1] !== '/dev/null') path = patchPath(header[1]);
            if (!path && line.startsWith('diff --git ')) path = patchPath(line.split(/ (?="?b\/)/).at(-1));
          }
          if (line[0] === '+' && (inHunk || !line.startsWith('+++ '))) added++;
          if (line[0] === '-' && (inHunk || !line.startsWith('--- '))) removed++;
        }
        return { path, added, removed, patch: part, revision: diffRevision(part) };
      });
    }

    function activityGroups(items, rows, matchId, t) {
      // Group only consecutive successful operations. Errors, requests and live output
      // stay visible, and a search result opens its containing group automatically.
      const finished = item => {
        if (item?.kind !== 'tool' || item.status !== 'completed') return false;
        const result = parseToolOutput(item.output);
        return !result?.timedOut && !result?.aborted && !result?.error && !result?.exitCode;
      };
      const groups = [];
      for (let i = 0; i < rows.length;) {
        const start = i;
        if (!finished(items[i])) { groups.push(rows[i++]); continue; }
        while (i < rows.length && finished(items[i])) i++;
        if (i - start < 3) {
          groups.push(...rows.slice(start, i));
          continue;
        }
        const tools = items.slice(start, i);
        const open = matchId !== undefined && tools.some(item => item.id === matchId);
        groups.push(h('details', {
          className: 'dshcb-action-stack', key: 'actions-' + items[start].id, open: open || undefined,
        },
        h('summary', { className: 'dshcb-action-summary' }, glyph('chevron', 13), t('activityLog'),
          h('span', null, String(tools.length)),
          tools.some(item => item.autoApproved) && h('span', { className: 'dshcb-badge dshcb-badge-auto' }, t('autoApproved'))),
        rows.slice(start, i)));
      }
      return groups;
    }

    const ToolRow = memo(function ToolRow({ item, t, disabled, act }) {
      const titleKey = item.name === 'native_file_change' ? changeNames[item.changeAction] : toolNames[item.name];
      const title = titleKey ? t(titleKey) : item.name;
      const isCommand = item.name === 'local_run_command' || item.name === 'native_command';
      const isWebSearch = item.name === 'web_search';
      const subagent = item.subagent && typeof item.subagent === 'object' ? item.subagent : null;
      const agents = subagent
        ? (Array.isArray(subagent.agentsStates) ? subagent.agentsStates.length
          : (subagent.agentsStates && typeof subagent.agentsStates === 'object'
            ? Object.keys(subagent.agentsStates).length : 0))
        : 0;
      const isSubagent = Boolean(subagent) || String(item.name ?? '').startsWith('subagent:');
      const result = parseToolOutput(item.output);
      let status = statusKeys[item.status] || 'failed';
      if (result?.timedOut === true) status = 'commandTimedOut';
      else if (result?.aborted === true) status = 'commandCanceled';
      else if (typeof result?.exitCode === 'number' && result.exitCode !== 0) status = 'failed';
      const active = item.status === 'running' || item.status === 'queued';
      return h('article', { className: 'dshcb-tool', 'data-status': item.status },
        h('details', { className: 'dshcb-tool-details', open: active || item.status === 'approval' ? true : undefined },
          h('summary', { className: 'dshcb-tool-title' },
            h('span', { className: 'dshcb-tool-icon', 'aria-hidden': true },
              glyph(isSubagent ? 'fork' : (toolIcons[item.name] || 'terminal'), 13)),
            h('strong', null, title),
            (item.command || item.path) && h('span', { className: 'dshcb-tool-summary-text' },
              String(item.command || item.path).split('\n', 1)[0].slice(0, 140)),
            item.autoApproved === true && h('span', { className: 'dshcb-badge dshcb-badge-auto' }, t('autoApproved')),
            agents > 0 && h('span', { className: 'dshcb-badge' }, fill(t('agentsCount'), { count: agents })),
            h('span', { className: 'dshcb-tool-state' },
              h('span', { className: 'dshcb-dot', 'data-status': item.status, 'aria-hidden': true }),
              t(status)),
            active && h('span', { className: 'dshcb-dots', 'aria-hidden': true }, h('i'), h('i'), h('i'))),
          h('div', { className: 'dshcb-tool-body' },
            isCommand && item.workdir && h('div', { className: 'dshcb-tool-label' }, t('workdir')),
            (item.workdir || item.path) && h('div', { className: 'dshcb-tool-path' }, item.workdir || item.path),
            Number.isInteger(item.timeoutSeconds) && h('div', { className: 'dshcb-tool-label' },
              Number.isFinite(result?.timeoutMs) && result.timeoutMs !== item.timeoutSeconds * 1000
                ? t('effectiveTimeLimit') + ' ' + result.timeoutMs / 1000 + ' ' + t('seconds')
                : t('timeLimit') + ' ' + item.timeoutSeconds + ' ' + t('seconds')),
            item.command && (isCommand || isWebSearch
              ? h(React.Fragment, null,
                h('div', { className: 'dshcb-tool-label' }, isWebSearch ? t('searchQuery') : t('commandText')),
                h('pre', { className: 'dshcb-command', tabIndex: 0, 'aria-label': isWebSearch ? t('searchQuery') : t('commandText') }, item.command))
              : h('code', null, item.command)),
            item.change && ['before', 'after'].map(side => typeof item.change[side] === 'string'
              && h('section', { key: side }, h('div', { className: 'dshcb-tool-label' }, t(side)),
                h('pre', { className: 'dshcb-command', tabIndex: 0, 'aria-label': t(side) },
                  item.change[side].replace(/[\p{Cf}\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/gu,
                    character => '\\u{' + character.codePointAt(0).toString(16) + '}')))),
            item.progress && h('pre', { className: 'dshcb-tool-label' }, item.progress),
            item.status === 'running' && item.liveOutput?.text && h(LiveOutput, { output: item.liveOutput, t }),
            (item.output || isWebSearch) && h('div', { className: 'dshcb-tool-output' },
              h('div', { className: 'dshcb-tool-label' }, t('output')),
              isWebSearch
                ? (item.output
                  ? h('pre', null, item.output)
                  : h('span', { className: 'dshcb-tool-hint' }, t('webSearchHint')))
                : h(ToolOutput, { output: item.output, value: result, t })))),
        item.status === 'approval' && h('div', {
          className: 'dshcb-actions dshcb-decision', role: 'group', tabIndex: -1,
          'aria-label': t('progressReview'), 'aria-keyshortcuts': 'Enter Escape',
          onKeyDown: event => {
            // Never intercept typing or the native keyboard behavior of the two buttons.
            if (disabled || event.target !== event.currentTarget || event.defaultPrevented || event.repeat
              || event.nativeEvent?.isComposing || event.isComposing || event.keyCode === 229
              || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
              || !['Enter', 'Escape'].includes(event.key)) return;
            event.preventDefault();
            event.stopPropagation();
            act('approve', { id: item.id, allow: event.key === 'Enter' });
          },
        },
          button(t(item.change ? 'applyChange' : 'allow'), {
            className: 'dshcb-approve', disabled,
            children: h('kbd', null, 'Enter'),
            onClick: () => act('approve', { id: item.id, allow: true }),
          }, true, true),
          button(t('deny'), {
            className: 'dshcb-ghost dshcb-reject', disabled,
            children: h('kbd', null, 'Esc'),
            onClick: () => act('approve', { id: item.id, allow: false }),
          })));
    });

    const MessageRow = memo(function MessageRow({ item, t, streaming, reuse, implement, files }) {
      const user = item.kind === 'user';
      const text = String(item.text ?? '');
      const actions = text && !streaming && h('div', { className: 'dshcb-message-actions' },
        h(CopyButton, { text, t, label: 'copyText' }),
        user && reuse && button(null, {
          className: 'dshcb-ghost', icon: 'edit', title: t('usePrompt'), 'aria-label': t('usePrompt'),
          onClick: () => reuse(text),
        }),
        item.proposedPlan && implement && button(t('implement'), {
          className: 'dshcb-ghost', icon: 'arrowUp', onClick: implement,
        }));
      if (user) {
        return h('div', { className: 'dshcb-message dshcb-message-user', 'data-user': 'true' },
          h('div', { className: 'dshcb-bubble' }, text),
          Array.isArray(item.files) && item.files.map((file, i) => h('span', {
            key: i, className: 'dshcb-file-tag',
          }, glyph('file'), file.name, formatBytes(file.size))),
          actions);
      }
      return h('div', { className: 'dshcb-message dshcb-message-assistant', 'data-user': 'false' },
        item.proposedPlan && h('strong', { className: 'dshcb-proposed' }, glyph('list'), t('proposed')),
        h('div', { className: 'dshcb-md', 'data-streaming': streaming ? 'true' : 'false' },
          markdownBlocks(item.text, t, files)),
        streaming && !text.trim() ? shimmerRows(2) : actions);
    });

    const ReasoningRow = memo(function ReasoningRow({ item, t, open, elapsed, isLast, onToggle }) {
      const running = item.status === 'running';
      const text = item.text || item.summary || '';
      if (!text && !running) return null;
      const duration = !running && Number.isFinite(elapsed)
        ? fill(t('thinkingFor'), { seconds: elapsed }) : null;
      return h('details', {
        className: 'dshcb-reasoning', 'data-running': running ? 'true' : 'false',
        open: running || open ? true : undefined,
      },
      h('summary', {
        onClick: event => {
          event?.preventDefault?.();
          if (!running && typeof onToggle === 'function') onToggle(item.id, isLast);
        },
      },
      h('span', { className: 'dshcb-reasoning-title' },
        h(Icon, { name: 'spark', size: 12 }),
        running ? t('thinking') : t('reasoning')),
      running && h('span', { className: 'dshcb-dots', 'aria-hidden': true }, h('i'), h('i'), h('i')),
      duration && h('span', { className: 'dshcb-reasoning-meta' }, duration)),
      h('div', { className: 'dshcb-reasoning-body' },
        text || null,
        running ? shimmerRows(2) : null));
    });

    const PlanCard = memo(function PlanCard({ plan, t }) {
      const steps = Array.isArray(plan?.steps) ? plan.steps.filter(step => step !== null && step !== undefined) : [];
      const statusOf = step => (step && typeof step === 'object' && typeof step.status === 'string' ? step.status : null);
      const textOf = step => (step && typeof step === 'object' ? step.step : String(step ?? ''));
      const done = steps.filter(step => statusOf(step) === 'completed').length;
      const percent = steps.length ? Math.round((done / steps.length) * 100) : 0;
      return h('section', { className: 'dshcb-plan', 'aria-label': t('plan') },
        h('div', { className: 'dshcb-plan-head' },
          h('span', { className: 'dshcb-plan-title' }, t('plan')),
          steps.length > 0 && h('span', { className: 'dshcb-plan-count' }, done + ' / ' + steps.length)),
        steps.length > 0 && h('div', { className: 'dshcb-plan-track', 'aria-hidden': true },
          h('span', { style: { width: percent + '%' } })),
        plan?.explanation && h('p', { className: 'dshcb-plan-explain' }, plan.explanation),
        h('ol', null, steps.map((step, index) => h('li', {
          key: index, 'data-status': statusOf(step) ?? 'pending',
        },
        h('span', { className: 'dshcb-plan-mark', 'aria-hidden': true }, statusOf(step) === 'completed' ? '\u2713' : ''),
        textOf(step)))));
    });

    const ReviewBanner = memo(function ReviewBanner({ review, t, files }) {
      const running = review.state === 'running';
      const findings = Array.isArray(review.findings)
        ? review.findings.filter(finding => finding && typeof finding === 'object') : [];
      if (running) {
        return h('section', {
          className: 'dshcb-review', 'data-state': 'running', role: 'status',
          'aria-label': t('reviewRunning'),
        },
        h('div', { className: 'dshcb-review-head' },
          h(Icon, { name: 'search', size: 14 }),
          h('strong', null, t('reviewRunning')),
          h('span', { className: 'dshcb-dots', 'aria-hidden': true }, h('i'), h('i'), h('i'))));
      }
      return h('section', {
        className: 'dshcb-review', 'data-state': 'complete', role: 'region',
        'aria-label': t('reviewComplete'),
      },
      h('div', { className: 'dshcb-review-head' },
        h(Icon, { name: 'shield', size: 14 }),
        h('strong', null, t('reviewComplete')),
        findings.length > 0 && h('span', { className: 'dshcb-badge' },
          fill(t('reviewFindings'), { count: findings.length }))),
      typeof review.summary === 'string' && review.summary
        && h('div', { className: 'dshcb-review-summary' }, markdownBlocks(review.summary, t, files)),
      !findings.length && !(typeof review.summary === 'string' && review.summary.trim())
        && h('p', { className: 'dshcb-review-empty' }, t('reviewNoFindings')),
      findings.length > 0 && h('div', { className: 'dshcb-findings' }, findings.map((finding, index) => {
        const path = typeof finding.path === 'string' && finding.path ? finding.path : '';
        const line = Number.isFinite(finding.line) ? finding.line
          : Number.isFinite(Number(finding.line)) && finding.line !== null && finding.line !== '' ? Number(finding.line) : null;
        const location = path ? path + (line !== null ? ':' + line : '') : '';
        return h('article', { key: 'finding-' + index, className: 'dshcb-finding' },
          h('div', { className: 'dshcb-finding-head' },
            h('strong', null, typeof finding.title === 'string' && finding.title
              ? finding.title : t('reviewFinding')),
            typeof finding.priority === 'string' && finding.priority
              && h('span', {
                className: 'dshcb-badge dshcb-finding-priority',
                'data-priority': finding.priority.toLowerCase(),
              }, finding.priority)),
          typeof finding.body === 'string' && finding.body
            && h('p', { className: 'dshcb-finding-body' }, finding.body),
          location && (sourceLink(location, location, files) || h('code', { className: 'dshcb-finding-path' }, location)));
      })));
    });

    async function post(action, data = {}) {
      try {
        const response = await fetch(route + action, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
        });
        const value = await response.json().catch(() => ({ code: 'operation_failed' }));
        return { ok: response.ok, value: value && typeof value === 'object' ? value : { code: 'operation_failed' } };
      } catch {
        return { ok: false, value: { code: 'operation_failed' } };
      }
    }

    function conversationKey(binding, threadId = binding?.threadId) {
      return JSON.stringify([binding?.alias, binding?.workspace, Boolean(binding?.native), threadId]);
    }

    function sameConversation(a, b) {
      return a?.alias === b?.alias && a?.workspace === b?.workspace
        && Boolean(a?.native) === Boolean(b?.native) && a?.threadId === b?.threadId;
    }

    function approvalItem(state) {
      return Array.isArray(state?.items) ? state.items.find(item =>
        item?.kind === 'tool' && item.status === 'approval') : null;
    }

    // The stream remains mounted while DSH shows another page. Keep one sender for the
    // active chat, independent of how many panels are currently subscribed to it.
    function createFollowUps(current, online, publish) {
      const empty = () => ({
        items: [], paused: false, editing: null, sending: null, steering: null,
        failed: null, error: null, images: null,
      });
      let state = empty();
      let timer = null;
      let generation = 0;
      let turnStarts = 0;
      // A paused queue can contain file contents. Keep it in this plugin instance only.
      const parked = new Map();

      function clearActive() {
        generation++;
        clearTimeout(timer);
        timer = null;
        state = empty();
      }

      function change(patch) {
        state = { ...state, ...patch };
        publish();
      }

      function wait(ms) {
        clearTimeout(timer);
        timer = setTimeout(() => { timer = null; void drain(); }, ms);
      }

      function destination(snapshot) {
        return { connectionId: snapshot.connectionId, threadId: snapshot.binding.threadId };
      }

      async function drain() {
        const snapshot = current();
        const first = state.items[0];
        if (!first || !online() || timer !== null || state.paused || state.editing || state.sending || state.steering
          || snapshot?.status !== 'connected' || snapshot.busy || snapshot.switching || !snapshot.binding?.threadId) return;
        const scope = generation;
        const before = turnStarts;
        change({ sending: first.id, items: state.items.slice(1), error: null });
        const { ok, value } = await post('send', {
          expected: destination(snapshot),
          ...(first.collaboration ? { mode: first.collaboration } : {}),
          ...(first.text ? { text: first.text } : {}),
          ...(first.images.length ? { images: first.images } : {}),
          ...(first.files.length ? { files: first.files } : {}),
        });
        if (scope !== generation) return;
        if (ok) {
          // A fast turn may finish before the POST returns. If no busy event arrived
          // yet, allow time for it before trying the next queued message.
          if (before === turnStarts && state.items.length) wait(1200);
          change({ sending: null, images: value.images ?? null });
          void drain();
          return;
        }
        const attempts = (first.attempts || 0) + 1;
        const items = [{ ...first, attempts }, ...state.items];
        // An interrupted response does not prove the server rejected the message.
        // Keep ambiguous deliveries for the user to inspect rather than sending twice.
        if (attempts <= MAX_QUEUE_RETRIES && ['turn_busy', 'turn_failed'].includes(value.code)
          && turnStarts === before) {
          wait(800);
          change({ sending: null, items });
        } else {
          change({ sending: null, items, paused: true, failed: first.id, error: value });
        }
      }

      function observe(previous, next) {
        const a = previous?.binding;
        const b = next.binding;
        if (!sameConversation(a, b)) {
          if (a?.threadId && state.items.length) {
            parked.set(conversationKey(a), { items: state.items, editing: state.editing, error: state.error });
          }
          clearActive();
          const key = conversationKey(b);
          if (b?.threadId && parked.has(key)) {
            state = { ...state, ...parked.get(key), paused: true };
            parked.delete(key);
          }
        }
        const changedConnection = previous?.connectionId && previous.connectionId !== next.connectionId;
        const failed = previous?.busy && !next.busy && next.error?.code === 'turn_failed';
        if ((next.status !== 'connected' || changedConnection || failed) && (state.items.length || state.sending)) {
          state = { ...state, paused: true, error: failed ? next.error : state.error };
        }
        if (next.busy && !previous?.busy) {
          turnStarts++;
          clearTimeout(timer);
          timer = null;
        }
        void drain();
      }

      return {
        get state() { return state; },
        observe,
        reset() { clearActive(); parked.clear(); },
        pending(binding, id) { return parked.get(conversationKey(binding, id))?.items.length ?? 0; },
        add(item, binding, uncertain) {
          if (!sameConversation(binding, current()?.binding)) return false;
          change({ items: [...state.items, item], ...(uncertain ? { paused: true, error: uncertain } : {}) });
          void drain();
          return true;
        },
        pause(paused) {
          change({ paused, failed: null, error: null });
          void drain();
        },
        remove(id) {
          if (id === state.steering) return;
          const items = state.items.filter(item => item.id !== id);
          change({ items, editing: state.editing?.id === id ? null : state.editing,
            ...(state.failed === id ? { failed: null, error: null } : {}),
            ...(!items.length ? { paused: false, error: null } : {}) });
          void drain();
        },
        moveUp(id) {
          const items = state.items.slice();
          const i = items.findIndex(item => item.id === id);
          if (i < 1 || state.steering) return;
          [items[i - 1], items[i]] = [items[i], items[i - 1]];
          change({ items });
        },
        edit(editing) {
          change({ editing });
          if (!editing) void drain();
        },
        save() {
          if (!state.editing) return;
          const { id, text } = state.editing;
          const items = state.items.map(item => item.id === id
            ? { ...item, text: text.trim(), attempts: 0 } : item);
          change({ items, editing: null, failed: null, error: null });
          void drain();
        },
        async steer(id) {
          const snapshot = current();
          const item = state.items.find(entry => entry.id === id);
          if (!online() || !snapshot?.busy || !snapshot.binding?.threadId || state.steering || state.editing
            || !item?.text || item.files.length || item.images.length) return;
          const scope = generation;
          change({ steering: id, error: null });
          const { ok, value } = await post('steer', {
            text: item.text, expected: { ...destination(snapshot), turnId: snapshot.turnId },
          });
          if (scope !== generation) return;
          if (ok) {
            const items = state.items.filter(entry => entry.id !== id);
            change({ steering: null, items, paused: items.length > 0 && state.paused, failed: null });
          } else {
            change({ steering: null, paused: true, error: value });
          }
          void drain();
        },
      };
    }

    function notifyBackground(previous, state, t, mounted, queue) {
      if (!t || !previous || previous.status !== 'connected' || state.status !== 'connected'
        || previous.connectionId !== state.connectionId || !sameConversation(previous.binding, state.binding)
        || (mounted && !document.hidden)) return;
      const approval = approvalItem(state);
      const needsInput = state.inputRequest?.id && state.inputRequest.id !== previous.inputRequest?.id;
      const needsApproval = approval && approval.id !== approvalItem(previous)?.id;
      const failed = previous.busy && !state.busy && state.error?.code === 'turn_failed';
      const finished = previous.busy && !state.busy && (failed || queue.paused || (!queue.items.length && !queue.sending));
      if (!needsInput && !needsApproval && !finished) return;
      if (!readClientSettings().notifications || currentNotificationPermission() !== 'granted') return;
      const latest = finished && Array.isArray(state.items)
        ? state.items.findLast(item => item?.kind === 'user' || (item?.kind === 'assistant' && item.text)) : null;
      const reply = latest?.kind === 'assistant' && typeof latest.text === 'string' ? latest.text.trim() : '';
      const title = needsInput ? 'inputRequestTitle' : needsApproval ? 'waiting'
        : failed ? 'notificationFailed' : 'notificationTitle';
      const body = needsInput || needsApproval || failed ? t('attentionBody') : reply.slice(0, 120) || t('notificationBody');
      try { new Notification(t(title), { body, tag: 'dshcb-turn' }); } catch { /* optional desktop integration */ }
    }

    // DSH unmounts the panel on navigation. Keep the stream until the plugin unloads.
    const live = (() => {
      const listeners = new Set();
      const initialDelay = 1_500;
      let delay = initialDelay;
      let snapshot = null;
      let streamError = false;
      let stream = null;
      let retry = null;
      let translate = null;
      // Notes may contain source code. Keep them only while the plugin is loaded.
      const notes = new Map();

      const publish = () => {
        for (const listener of [...listeners]) {
          try { listener(snapshot); } catch { /* one broken panel must not stop the others */ }
        }
      };

      const followUps = createFollowUps(() => snapshot, () => !streamError, publish);

      function interrupted() {
        // A CONNECTING EventSource already retries in the browser.
        if (!stream || stream.readyState === EventSource.CLOSED) {
          stream = null;
          retry = setTimeout(() => {
            retry = null;
            start();
          }, delay);
          delay = Math.min(delay * 2, 15_000);
        }
        streamError = true;
        publish();
      }

      function sameChange(left, right) {
        if (left === right) return true;
        if (!left || !right || typeof left !== typeof right) return false;
        if (typeof left === 'string') return left === right;
        return left.action === right.action && left.before === right.before && left.after === right.after;
      }

      function sameFeedItem(left, right) {
        if (left === right) return true;
        if (!left || !right || left.id !== right.id || left.kind !== right.kind || left.status !== right.status) return false;
        if (left.text !== right.text || left.summary !== right.summary || left.output !== right.output
          || left.command !== right.command || left.path !== right.path || left.workdir !== right.workdir
          || left.name !== right.name || left.progress !== right.progress || left.diff !== right.diff
          || left.autoApproved !== right.autoApproved || left.changeAction !== right.changeAction
          || left.proposedPlan !== right.proposedPlan || left.steer !== right.steer
          || left.error !== right.error || left.code !== right.code || left.notice !== right.notice
          || left.timeoutSeconds !== right.timeoutSeconds || left.mime !== right.mime
          || left.size !== right.size || left.generated !== right.generated
          || left.liveOutput?.text !== right.liveOutput?.text
          || left.liveOutput?.truncated !== right.liveOutput?.truncated
          || !sameChange(left.change, right.change)) return false;
        if (left.files || right.files || left.subagent || right.subagent || left.autoReview || right.autoReview) {
          return JSON.stringify(left.files) === JSON.stringify(right.files)
            && JSON.stringify(left.subagent) === JSON.stringify(right.subagent)
            && JSON.stringify(left.autoReview) === JSON.stringify(right.autoReview);
        }
        return true;
      }

      function reconcileSnapshot(previous, next) {
        if (!previous || !next) return next;
        if (Array.isArray(previous.items) && Array.isArray(next.items) && previous.items.length) {
          const byId = new Map();
          for (const item of previous.items) {
            if (item && typeof item.id === 'string') byId.set(item.id, item);
          }
          let reused = 0;
          const merged = next.items.map(item => {
            const old = item && typeof item.id === 'string' ? byId.get(item.id) : null;
            if (old && sameFeedItem(old, item)) {
              reused += 1;
              return old;
            }
            return item;
          });
          next.items = reused === previous.items.length && merged.length === previous.items.length
            && merged.every((item, idx) => item === previous.items[idx])
            ? previous.items : merged;
        }
        if (previous.plan && next.plan && JSON.stringify(previous.plan) === JSON.stringify(next.plan)) {
          next.plan = previous.plan;
        }
        if (previous.review && next.review && JSON.stringify(previous.review) === JSON.stringify(next.review)) {
          next.review = previous.review;
        }
        return next;
      }

      function start() {
        if (stream || retry !== null) return;
        try {
          stream = new EventSource(route + 'events');
        } catch {
          interrupted();
          return;
        }
        const source = stream;
        source.onerror = () => {
          if (stream === source) interrupted();
        };
        source.onmessage = event => {
          if (stream !== source) return;
          let next;
          try { next = JSON.parse(event.data); } catch { /* request a fresh snapshot below */ }
          if (typeof next?.status !== 'string') {
            source.close();
            interrupted();
            return;
          }
          // Opening the transport alone doesn't tell us whether the turn is still running.
          const previous = snapshot;
          snapshot = reconcileSnapshot(previous, next);
          streamError = false;
          delay = initialDelay;
          notifyBackground(previous, snapshot, translate, listeners.size > 0, followUps.state);
          followUps.observe(previous, snapshot);
          publish();
        };
      }

      return {
        get snapshot() { return snapshot; },
        get streamError() { return streamError; },
        followUps,
        notesFor(binding) { return binding?.threadId ? notes.get(conversationKey(binding)) : undefined; },
        updateNotes(binding, entries) {
          if (!binding?.threadId || !sameConversation(binding, snapshot?.binding)) return;
          const key = conversationKey(binding);
          if (entries.length) notes.set(key, entries);
          else notes.delete(key);
          publish();
        },
        subscribe(listener, t) {
          translate = t;
          listeners.add(listener);
          listener(snapshot);
          start();
          return () => listeners.delete(listener);
        },
        dispose() {
          listeners.clear();
          notes.clear();
          translate = null;
          followUps.reset();
          if (retry !== null) clearTimeout(retry);
          retry = null;
          stream?.close();
          stream = null;
          snapshot = null;
          streamError = false;
          delay = initialDelay;
        },
      };
    })();

    function readPreference(key, fallback) {
      try { return JSON.parse(localStorage.getItem('dshcb:' + key)) ?? fallback; } catch { return fallback; }
    }

    function savePreference(key, value) {
      try { localStorage.setItem('dshcb:' + key, JSON.stringify(value)); } catch { /* storage may be disabled */ }
    }

    function ProjectDirectory({ t, path, expected, open, revision, depth = 0 }) {
      const [page, setPage] = useState({ entries: [], offset: 0, loading: true });
      const [expanded, setExpanded] = useState(() => new Set());
      const offset = page.revision === revision ? page.offset : 0;
      useEffect(() => {
        let active = true;
        void post('project', { expected, op: 'list', path, offset }).then(({ ok, value }) => {
          if (!active) return;
          if (!ok || !Array.isArray(value.entries)) {
            setPage({ entries: [], revision, offset, loading: false, error: true });
            return;
          }
          setPage(previous => {
            const items = new Map(offset ? previous.entries.map(entry => [entry.name, entry]) : []);
            for (const entry of value.entries) items.set(entry.name, entry);
            const entries = [...items.values()].sort((a, b) =>
              Number(b.type === 'directory') - Number(a.type === 'directory')
                || a.name.localeCompare(b.name, undefined, { numeric: true }));
            return { entries, revision, offset, next: offset + value.entries.length, more: value.truncated === true && value.entries.length > 0 };
          });
        });
        return () => { active = false; };
      }, [path, expected.connectionId, expected.threadId, offset, revision]);

      function toggle(name) {
        setExpanded(current => {
          const next = new Set(current);
          if (next.has(name)) next.delete(name);
          else next.add(name);
          return next;
        });
      }
      return h('div', { className: 'dshcb-tree-group', style: { '--depth': Math.min(depth, 12) } },
        page.entries.map(entry => {
          const child = path === '.' ? entry.name : path + '/' + entry.name;
          const folder = entry.type === 'directory';
          const show = folder && expanded.has(entry.name);
          return h('div', { key: entry.name },
            h('button', { type: 'button', className: 'dshcb-tree-row', title: child,
              'aria-expanded': folder ? show : undefined, 'data-folder': folder,
              onClick: () => folder ? toggle(entry.name) : open({ path: child }),
            }, folder && glyph('chevron', 12), glyph(folder ? 'folder' : 'file', 15), h('span', null, entry.name)),
            show && h(ProjectDirectory, { t, path: child, expected, open, revision, depth: depth + 1 }));
        }),
        page.loading && h('p', { className: 'dshcb-note', role: 'status' }, t('loading')),
        page.error && h('p', { className: 'dshcb-note', role: 'alert' }, t('previewFailed')),
        !page.loading && !page.error && !page.entries.length && h('p', { className: 'dshcb-note' }, t('folderEmpty')),
        page.more && !page.loading && button(t('loadMore'), {
          className: 'dshcb-ghost', onClick: () => setPage({ ...page, loading: true, offset: page.next }),
        }));
    }

    function ProjectFile({ t, expected, target, insert, remaining, revision }) {
      const [result, setResult] = useState(null);
      useEffect(() => {
        let active = true;
        void post('project', { expected, op: 'read', path: target.path }).then(reply => {
          if (active) setResult({ ...reply, revision });
        });
        return () => { active = false; };
      }, [target.path, expected.connectionId, expected.threadId, revision]);
      if (!result) return h('p', { className: 'dshcb-note', role: 'status' }, t('loading'));
      if (!result.ok || typeof result.value.text !== 'string') {
        return h('p', { className: 'dshcb-note', role: 'alert' },
          t(result.value.code === 'invalid_text' ? 'previewBinary' : 'previewFailed'));
      }
      if (!result.value.text) return h('p', { className: 'dshcb-note' }, t('fileEmpty'));
      return h(SourcePreview, { t, target, insert, remaining, source: result.value, refreshing: result.revision !== revision });
    }

    function SourcePreview({ t, target, insert, remaining, source, refreshing }) {
      const lines = React.useMemo(() => source.text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n'), [source.text]);
      const lineHeight = 22;
      const viewport = useRef(null);
      const previousText = useRef(source.text);
      const [updated, setUpdated] = useState(false);
      const [start, setStart] = useState(0);
      const [jump, setJump] = useState('');
      const [query, setQuery] = useState('');
      const [match, setMatch] = useState(0);
      const validLine = n => Number.isSafeInteger(n) && n > 0 && n <= lines.length;
      const [invalid, setInvalid] = useState(Boolean(target.line && !validLine(target.line)));
      const [selection, setSelection] = useState(() => validLine(target.line)
        ? [target.line, validLine(target.end) ? target.end : target.line] : null);
      const matches = React.useMemo(() => {
        const needle = query.toLowerCase();
        const hits = [];
        if (needle) lines.forEach((line, i) => { if (line.toLowerCase().includes(needle)) hits.push(i + 1); });
        return hits;
      }, [lines, query]);
      const hit = matches[match];

      // Keep large source files scrollable without creating thousands of interactive nodes.
      function updateWindow(top) {
        setStart(Math.max(0, Math.floor(top / lineHeight / 48) * 48 - 48));
      }
      function reveal(line) {
        if (!validLine(line) || !viewport.current) return;
        const node = viewport.current;
        node.scrollTop = Math.max(0, (line - 1) * lineHeight - node.clientHeight / 3);
        updateWindow(node.scrollTop);
      }
      useLayoutEffect(() => { reveal(target.line); }, [target.line]);
      useLayoutEffect(() => {
        if (previousText.current === source.text) return;
        previousText.current = source.text;
        // Line numbers can refer to different code after a turn. Retain scroll position,
        // but require a new selection before inserting text from the revised document.
        setSelection(null);
        setUpdated(true);
        setMatch(0);
        setInvalid(false);
        updateWindow(Math.min(viewport.current?.scrollTop ?? 0, (lines.length - 1) * lineHeight));
      }, [source.text]);
      useLayoutEffect(() => { if (hit) reveal(hit); }, [hit, query]);
      function goToLine() {
        const line = Number(jump);
        if (!validLine(line)) { setInvalid(true); return; }
        setInvalid(false);
        setSelection([line, line]);
        reveal(line);
        viewport.current?.focus({ preventScroll: true });
      }
      function step(delta) {
        if (matches.length) setMatch(current => (current + delta + matches.length) % matches.length);
      }
      const first = selection ? Math.min(...selection) : 0;
      const last = selection ? Math.max(...selection) : 0;
      const range = first === last ? String(first) : first + '-' + last;
      const excerpt = React.useMemo(() => first ? lines.slice(first - 1, last).join('\n') : '', [first, last, lines]);
      const quote = '@' + quoteMentionPath(target.path) + ':' + range + '\n' + excerpt;
      const end = Math.min(start + 240, lines.length);
      // Transcript deltas can re-render the chat many times per second. Keep unchanged rows.
      const rows = React.useMemo(() => lines.slice(start, end).map((line, i) => {
        const n = start + i + 1;
        const selected = n >= first && n <= last;
        const index = hit === n && query ? line.toLowerCase().indexOf(query.toLowerCase()) : -1;
        return h('div', { key: n, className: 'dshcb-source-row', 'data-selected': selected, 'data-hit': hit === n },
          h('button', { type: 'button', tabIndex: -1, 'aria-label': fill(t('lineNumber'), { line: n }),
            title: t('previewTip'), 'aria-pressed': selected,
            onClick: e => setSelection([e.shiftKey && selection ? selection[0] : n, n]),
          }, String(n)), index === -1 ? h('code', null, line) : h('code', null,
            line.slice(0, index), h('mark', null, line.slice(index, index + query.length)), line.slice(index + query.length)));
      }), [lines, start, end, first, last, selection, hit, query, t]);

      function stepLine(event) {
        if (event.ctrlKey || event.metaKey || event.altKey || event.nativeEvent?.isComposing
          || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
        event.preventDefault();
        const node = event.currentTarget;
        const from = selection?.[1] ?? Math.floor(node.scrollTop / lineHeight) + 1;
        const line = Math.min(lines.length, Math.max(1, from + (event.key === 'ArrowUp' ? -1 : 1)));
        setSelection([event.shiftKey ? selection?.[0] ?? from : line, line]);
        if ((line - 1) * lineHeight < node.scrollTop || line * lineHeight > node.scrollTop + node.clientHeight) reveal(line);
      }
      return h('div', { className: 'dshcb-source' },
        h('div', { className: 'dshcb-source-search' },
          glyph('search'),
          h('input', { type: 'search', value: query, placeholder: t('findInFile'), 'aria-label': t('findInFile'),
            onChange: e => { setQuery(e.target.value); setMatch(0); },
            onKeyDown: e => {
              if (e.nativeEvent?.isComposing || e.keyCode === 229) return;
              if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
              if (e.key === 'Escape' && query) { e.preventDefault(); e.stopPropagation(); setQuery(''); setMatch(0); }
            },
          }),
          query && h('span', { role: 'status' }, (matches.length ? match + 1 : 0) + '/' + matches.length),
          query && button(null, { icon: 'arrowUp', className: 'dshcb-ghost', 'aria-label': t('olderMatch'),
            disabled: !matches.length, onClick: () => step(-1) }),
          query && button(null, { icon: 'down', className: 'dshcb-ghost', 'aria-label': t('newerMatch'),
            disabled: !matches.length, onClick: () => step(1) }),
          h('input', { className: 'dshcb-jump-line', inputMode: 'numeric', value: jump, maxLength: 9,
            'aria-label': t('goToLine'), placeholder: t('goToLine'), 'aria-invalid': invalid,
            onChange: e => { setJump(e.target.value); setInvalid(false); },
            onKeyDown: e => {
              if (e.key !== 'Enter' || e.nativeEvent?.isComposing || e.keyCode === 229) return;
              e.preventDefault();
              goToLine();
            },
          })),
        invalid && h('div', { className: 'dshcb-note', role: 'alert' }, t('noLine')),
        source.truncated && h('div', { className: 'dshcb-note', role: 'status' }, t('previewClipped')),
        h('div', { className: 'dshcb-source-lines', ref: viewport, tabIndex: 0, role: 'region',
          'aria-label': target.path, onKeyDown: stepLine,
          style: { '--line-height': lineHeight + 'px' }, onScroll: e => updateWindow(e.currentTarget.scrollTop) },
          h('div', { style: { paddingTop: start * lineHeight, paddingBottom: (lines.length - end) * lineHeight } },
            rows)),
        h('div', { className: 'dshcb-source-foot' },
          !selection && h('span', { role: 'status' }, t(updated ? 'sourceUpdated' : 'previewTip')),
          selection && h('span', { role: 'status' }, quote.length > remaining ? t('selectionLong') : range),
          selection && h(CopyButton, { t, text: excerpt, label: 'copyCode' }),
          selection && button(t('insertLines'), { icon: 'plus', className: 'dshcb-ghost',
            disabled: refreshing || quote.length > remaining, onClick: () => insert(quote) })));
    }

    function Panel({ t }) {
      const root = useRef(null);
      const [nav, setNav] = useState(() => readPreference('sidebar', 'auto'));
      const [mobileNav, setMobileNav] = useState(false);
      const [pins, setPins] = useState(() => {
        const stored = readPreference('pins', []);
        return Array.isArray(stored) ? stored : [];
      });
      const [quick, setQuick] = useState(null);
      const [quickMode, setQuickMode] = useState('commands');
      const fileSearch = quickMode === 'files';
      const [fileResults, setFileResults] = useState(null);
      const [quickIndex, setQuickIndex] = useState(0);
      const [findText, setFindText] = useState(null);
      const [matchIndex, setMatchIndex] = useState(0);
      const [showJump, setShowJump] = useState(false);
      const [planning, setPlanning] = useState(false);
      const [snapshot, setSnapshot] = useState(() => live.snapshot);
      const [alias, setAlias] = useState('');
      const [workspace, setWorkspace] = useState('');
      const [native, setNative] = useState(true);
      const [draft, setDraft] = useState('');
      const [busyActions, setBusyActions] = useState([]);
      const [error, setError] = useState(null);
      const [streamError, setStreamError] = useState(() => live.streamError);
      const [drawer, setDrawer] = useState(null);
      const [historySearch, setHistorySearch] = useState('');
      const [attachments, setAttachments] = useState([]);
      const [attachmentError, setAttachmentError] = useState(null);
      const [dragging, setDragging] = useState(false);
      const [probe, setProbe] = useState(null);
      const [approval, setApproval] = useState('never');
      const [sandbox, setSandbox] = useState('workspace-write');
      const [policyNotice, setPolicyNotice] = useState(null);
      const [confirm, setConfirm] = useState(null);
      const [commandNotices, setCommandNotices] = useState([]);
      const [paletteIndex, setPaletteIndex] = useState(0);
      const [paletteDismissed, setPaletteDismissed] = useState(false);
      const [statusOpen, setStatusOpen] = useState(false);
      const [imagePreviews, setImagePreviews] = useState([]);
      const [lightbox, setLightbox] = useState(null);
      const [threadMenu, setThreadMenu] = useState(null);
      const [mcpState, setMcpState] = useState(null);
      const [openReasoning, setOpenReasoning] = useState({});
      const [reasoningElapsed, setReasoningElapsed] = useState({});
      const [autoApprove, setAutoApprove] = useState(false);
      const [clientSettings, setClientSettings] = useState(readClientSettings);
      const [followUpMode, setFollowUpMode] = useState(
        clientSettings.followUpDefault === 'steer' ? 'steer' : 'queue',
      );
      const [settingsOpen, setSettingsOpen] = useState(false);
      const [goalOpen, setGoalOpen] = useState(false);
      const [goalObjective, setGoalObjective] = useState('');
      const [goalStatusValue, setGoalStatusValue] = useState('active');
      const [goalBudget, setGoalBudget] = useState('');
      const [goalBusy, setGoalBusy] = useState(false);
      const [goalError, setGoalError] = useState(null);
      const [headerMenu, setHeaderMenu] = useState(false);
      const [changesOpen, setChangesOpen] = useState(false);
      const [projectState, setProjectState] = useState(null);
      const [changesState, setChangesState] = useState({
        status: null, loading: false, failed: false, error: null,
        selected: null, diff: null, diffLoading: false, diffError: null, actionBusy: null,
      });
      const [worktreesOpen, setWorktreesOpen] = useState(false);
      const [worktreeState, setWorktreeState] = useState({
        list: null, loading: false, failed: false, error: null, name: '',
        creating: false, connecting: false, branches: null, branchesLoading: false, removing: null,
      });
      const [inputAnswers, setInputAnswers] = useState({});
      const [inputOther, setInputOther] = useState({});
      const [inputSubmitting, setInputSubmitting] = useState(false);
      const [inputError, setInputError] = useState(null);
      const [notificationPermission, setNotificationPermission] = useState(currentNotificationPermission);
      const followUps = live.followUps;
      const [queue, setQueue] = useState(() => followUps.state);
      const queued = queue.items;
      const [patchFocus, setPatchFocus] = useState(null);
      const [pendingNotes, setPendingNotes] = useState(() => live.notesFor(live.snapshot?.binding));
      const [notesOpen, setNotesOpen] = useState(false);
      const [splitDiff, setSplitDiff] = useState(() => readPreference('splitDiff', false) === true);
      const [wrapDiff, setWrapDiff] = useState(() => readPreference('wrapDiff', true) !== false);
      const [viewed, setViewed] = useState(() => new Map());
      const [diffOptions, setDiffOptions] = useState({});
      const patchFiles = React.useMemo(() => splitTurnPatch(snapshot?.diff?.patch), [snapshot?.diff?.patch]);
      const [modelMenu, setModelMenu] = useState(false);
      const [mention, setMention] = useState(null);
      const [workspaceOpen, setWorkspaceOpen] = useState(false);
      const [workspaceBusy, setWorkspaceBusy] = useState(null);
      const [workspaceError, setWorkspaceError] = useState(null);
      const [addAlias, setAddAlias] = useState('');
      const [addPath, setAddPath] = useState('');
      const [browse, setBrowse] = useState(null);
      const seeded = useRef(false);
      const autoConnect = useRef(null);
      const refreshedConnection = useRef(null);
      const mcpAutoLoaded = useRef(false);
      const pane = useRef(null);
      const stickToEnd = useRef(true);
      const wasConnected = useRef(false);
      const wasReconnecting = useRef(false);
      const inFlight = useRef(new Set());
      const composerRef = useRef(null);
      const fileInput = useRef(null);
      const reasoningStart = useRef({});
      const draftKey = useRef(null);
      const mentionTimer = useRef(null);
      const lastThread = useRef(null);
      const mentionSeq = useRef(0);
      const browseSeq = useRef(0);
      const settingsModal = useRef(null);
      const headerMenuRef = useRef(null);
      const changesSeq = useRef(0);
      const diffSeq = useRef(0);
      const changesAutoKey = useRef(null);
      const goalSyncKey = useRef(null);
      const inputModal = useRef(null);
      const changesDrawer = useRef(null);
      const worktreesModal = useRef(null);
      const settingsButton = useRef(null);
      const changesWereBusy = useRef(false);
      const historyIds = useRef(new Set());
      const historyKey = useRef(null);
      const wasHistoryLoading = useRef(false);
      const wasHistoryComplete = useRef(false);

      const state = typeof snapshot?.status === 'string' ? snapshot.status : null;
      const connected = state === 'connected';
      const connecting = state === 'connecting';
      const reconnecting = state === 'reconnecting';
      const busy = Boolean(snapshot?.busy);
      const isBusy = key => busyActions.includes(key);
      const controlBusy = Boolean(snapshot?.switching) || reconnecting || isBusy('connect') || isBusy('disconnect')
        || isBusy('resume') || isBusy('new');
      const failure = error || snapshot?.error || null;
      const reconnectFailure = Boolean(failure && failure.code === 'reconnect_failed'
        && (state === 'disconnected' || state === null));
      const retryTransient = Boolean(failure && failure.code === 'codex_error' && failure.willRetry === true);
      const notice = streamError ? t('streamError')
        : (reconnectFailure || retryTransient ? '' : errorText(t, failure));
      const errorHint = failure?.hint || '';
      const errorDetail = typeof failure?.detail === 'string' ? failure.detail : '';
      const binding = snapshot?.binding;
      const notes = pendingNotes || [];
      const noteScope = conversationKey(binding);
      const turnKey = JSON.stringify([snapshot?.connectionId, binding?.threadId, snapshot?.diff?.turnId]);
      const turnFile = patchFocus?.key === turnKey ? patchFiles.find((file, i) => (file.path || i) === patchFocus.file) : null;
      const turnDocument = React.useMemo(() => diffDocument(turnFile?.patch), [turnFile?.patch]);
      const gitDocument = React.useMemo(() => diffDocument(changesState.diff?.patch), [changesState.diff?.patch]);
      useEffect(() => {
        setNotesOpen(false);
        setViewed(new Map());
        setDiffOptions({});
      }, [noteScope]);
      const models = snapshot?.models ?? [];
      const saved = snapshot?.settings?.connections ?? [];
      const account = snapshot?.account;
      const usage = snapshot?.usage;
      const totalUsage = usage?.total;
      const contextTokens = usage?.last?.totalTokens;
      const limits = snapshot?.rateLimits;
      const plan = snapshot?.plan;
      const thread = snapshot?.thread ?? null;
      const currentModel = models.find(entry => entry.id === binding?.model) ?? null;
      const efforts = currentModel?.efforts ?? [];
      const contextPercent = Number.isFinite(contextTokens) && usage.contextWindow > 0
        ? Math.max(0, Math.min(100, Math.round((contextTokens / usage.contextWindow) * 100))) : null;
      const capabilities = snapshot?.capabilities && typeof snapshot.capabilities === 'object' ? snapshot.capabilities : {};
      const nativeMode = binding?.native === true;
      const listedApprovals = Array.isArray(capabilities.approvalPolicies) && capabilities.approvalPolicies.length
        ? capabilities.approvalPolicies.filter(entry => typeof entry === 'string' && entry)
        : policyDefaults;
      const approvalOptions = nativeMode ? ['never'] : listedApprovals;
      if (!approvalOptions.length) approvalOptions.push('never');
      const listedSandboxes = Array.isArray(capabilities.sandboxes) && capabilities.sandboxes.length
        ? capabilities.sandboxes.filter(entry => typeof entry === 'string' && entry)
        : sandboxDefaults;
      const allSandboxes = listedSandboxes.length ? listedSandboxes : sandboxDefaults.slice();
      const sandboxOptions = allSandboxes;
      if (!sandboxOptions.length) sandboxOptions.push('workspace-write');
      const rawApproval = approval || binding?.approvalPolicy || 'untrusted';
      const approvalValue = nativeMode ? 'never'
        : (approvalOptions.includes(rawApproval) ? rawApproval : approvalOptions[0]);
      const rawSandbox = sandbox || binding?.sandbox || 'workspace-write';
      const sandboxValue = sandboxOptions.includes(rawSandbox) ? rawSandbox : sandboxOptions[0];
      const reconnectState = snapshot?.reconnect && typeof snapshot.reconnect === 'object' ? snapshot.reconnect : null;
      const reconnectAttempt = Number(reconnectState?.attempt) || 0;
      const reconnectMax = Number(reconnectState?.maxAttempts) || 0;
      const reconnectSeconds = Number.isFinite(reconnectState?.delayMs) ? Math.max(0, reconnectState.delayMs / 1000) : 0;
      // The host reports the final retry attempt while still waiting; it only clears `reconnect`
      // and sets error.code='reconnect_failed' once the retries are truly exhausted.
      const reconnectFailed = reconnectFailure;
      // While reconnecting (or after the retries ran out) the previous conversation is still ours:
      // keep its feed visible and never fall back to the setup card.
      const reconnectView = Boolean(!connected && binding
        && (connecting || reconnecting || reconnectFailure || reconnectFailed));
      const mcpServers = mcpState?.servers ?? snapshot?.mcp ?? null;
      const mcpLoading = Boolean(mcpState?.loading);
      // History replay: the host reports when the replay finished. While it is loading every
      // item already in the snapshot is history; afterwards only the ids captured at load time.
      const historyState = snapshot?.history && typeof snapshot.history === 'object' ? snapshot.history : null;
      const historyLoading = historyState?.loaded === false;
      const historyComplete = historyState?.loaded === true;
      const review = snapshot?.review && typeof snapshot.review === 'object' ? snapshot.review : null;
      const goal = snapshot?.goal && typeof snapshot.goal === 'object' ? snapshot.goal : null;
      const goalActive = Boolean(goal && goal.status !== 'complete');
      const steerSupported = capabilities.steer !== false;
      const slashText = connected && !attachments.length && draft.startsWith('/')
        ? ((/^\/([a-z-]*)/i.exec(draft) ?? ['', ''])[1]).toLowerCase()
        : null;
      const slashMatches = slashText === null ? [] : availableCommands().filter(id => id.startsWith(slashText));
      const paletteOpen = slashText !== null && !paletteDismissed && slashMatches.length > 0;
      const paletteSelection = Math.min(paletteIndex, Math.max(0, slashMatches.length - 1));
      const mentionEntries = mention ? [
        ...(Array.isArray(mention.entries) ? mention.entries : []),
        ...(Array.isArray(mention.plugins) ? mention.plugins.map(plugin => ({ ...plugin, kind: plugin?.kind || 'plugin' })) : []),
      ] : [];
      const mentionOptions = mentionEntries
        .filter(entry => entry && typeof entry === 'object')
        .map((entry, index) => {
          const kind = mentionKind(entry);
          const id = typeof entry.path === 'string' && entry.path ? entry.path
            : (typeof entry.name === 'string' ? entry.name : String(index));
          return { kind, entry, key: 'mention-' + kind + '-' + id + '-' + index };
        });
      const mentionSelection = Math.min(mention?.selected ?? 0, Math.max(0, mentionOptions.length - 1));
      const pendingApproval = approvalItem(snapshot);
      const notificationsSupported = notificationPermission !== 'unsupported';
      const notificationsDenied = notificationPermission === 'denied';
      const inputRequestRaw = snapshot?.inputRequest;
      const inputRequest = inputRequestRaw && typeof inputRequestRaw === 'object'
        && typeof inputRequestRaw.id === 'string' ? inputRequestRaw : null;
      const inputQuestions = inputRequest && Array.isArray(inputRequest.questions)
        ? inputRequest.questions.filter(question => question && typeof question === 'object'
          && typeof question.id === 'string') : [];
      const changesCapable = connected && capabilities.changes === true;
      const projectScope = connected && capabilities.projectFiles && binding?.threadId
        ? JSON.stringify([snapshot.connectionId, binding.workspace, binding.threadId]) : null;
      const project = projectScope && projectState?.scope === projectScope && projectState.visible ? projectState : null;
      const handlersRef = useRef({});
      handlersRef.current = { openProject, appendDraft, changeMode, request, implementDraft: t('implementDraft') };
      const stableHandlers = useRef(null);
      if (!stableHandlers.current) {
        stableHandlers.current = {
          openProject: target => handlersRef.current.openProject(target),
          appendDraft: text => handlersRef.current.appendDraft(text),
          implementPlan: () => {
            handlersRef.current.changeMode(false);
            handlersRef.current.appendDraft(handlersRef.current.implementDraft);
          },
          request: (action, data, options) => handlersRef.current.request(action, data, options),
          toggleReasoning: (id, isLast) => setOpenReasoning(current => ({
            ...current,
            [id]: !(current[id] ?? isLast),
          })),
        };
      }
      const files = React.useMemo(
        () => (projectScope ? { open: stableHandlers.current.openProject, workspace: binding.workspace } : null),
        [projectScope, binding?.workspace],
      );
      useEffect(() => { setProjectState(null); }, [projectScope]);
      useLayoutEffect(() => {
        if (!project?.target) return;
        const tab = root.current?.querySelector('.dshcb-file-tabs [data-current="true"]');
        tab?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }, [project?.target?.path]);
      const changesStatus = changesState.status;
      const changeCount = changesStatus
        ? ['staged', 'unstaged', 'untracked'].reduce((total, key) => total
          + (Array.isArray(changesStatus[key]) ? changesStatus[key].length : 0), 0) : 0;
      const worktreeList = Array.isArray(worktreeState.list) ? worktreeState.list : [];
      const recent = Array.isArray(snapshot?.recentThreads) ? snapshot.recentThreads : [];
      const activeChat = recent.find(entry => entry.id === binding?.threadId);
      const currentTitle = thread?.name || activeChat?.title || thread?.preview || t('newChat');
      const planSupported = capabilities.planMode === true;
      const pinKey = id => conversationKey(binding, id);
      const planKey = 'plan:' + pinKey(binding?.threadId);
      const isPinned = id => pins.includes(pinKey(id));
      const blocked = busy || controlBusy || streamError || Boolean(workspaceBusy || changesState.actionBusy || queue.sending) || isBusy('send');
      const feedItems = Array.isArray(snapshot?.items) ? snapshot.items : [];
      const needle = findText?.trim().toLowerCase();
      const matches = needle ? feedItems.filter(item =>
        [item?.text, item?.command, item?.summary, item?.name].some(value =>
          typeof value === 'string' && value.toLowerCase().includes(needle))) : [];
      const activeMatch = matches.length ? matchIndex % matches.length : 0;
      const matchId = matches[activeMatch]?.id;

      function availableCommands() {
        const listed = Array.isArray(capabilities.slash)
          ? capabilities.slash.filter(id => typeof id === 'string' && id)
          : null;
        const ids = listed ?? baseCommands;
        return COMMAND_ORDER.filter(id => ids.includes(id));
      }

      function statusText() {
        if (!snapshot) return t('loading');
        if (streamError) return t('disconnected');
        if (state === 'reconnecting') return t('reconnecting');
        if (['disconnected', 'connecting', 'connected'].includes(state)) return t(state);
        return t('disconnected');
      }

      function toggleNav() {
        const width = root.current?.clientWidth || 0;
        if (width < 900) { setMobileNav(value => !value); return; }
        const next = nav === 'closed' || changesOpen || project ? 'open' : 'closed';
        if (changesOpen) closeChanges();
        if (project) closeProject();
        setNav(next);
        savePreference('sidebar', next);
      }

      function togglePin(id) {
        if (!id) return;
        const key = pinKey(id);
        const next = pins.includes(key) ? pins.filter(item => item !== key) : [key, ...pins].slice(0, 128);
        setPins(next);
        savePreference('pins', next);
      }

      function openProject(target) {
        if (!projectScope) return;
        setQuick(null);
        setMobileNav(false);
        setHeaderMenu(false);
        closeChanges();
        setProjectState(previous => {
          const current = previous?.scope === projectScope ? previous : { scope: projectScope, tabs: [], revision: 0 };
          const selected = target === undefined ? current.target : target;
          const tabs = selected && !current.tabs.includes(selected.path) ? [...current.tabs, selected.path] : current.tabs;
          return { ...current, visible: true, tabs, target: selected, tree: current.tree || !selected };
        });
      }

      function closeProject() {
        setProjectState(current => current && { ...current, visible: false });
      }

      function refreshProject() {
        setProjectState(current => current?.visible ? { ...current, revision: current.revision + 1 } : current);
      }

      function closeProjectTab(path) {
        const tabs = project.tabs.filter(tab => tab !== path);
        const target = project.target?.path !== path ? project.target : tabs.length ? { path: tabs.at(-1) } : null;
        setProjectState({ ...project, tabs, target, tree: project.tree || !target });
      }

      function insertProjectText(text) {
        if (root.current?.clientWidth < 1060) closeProject();
        appendDraft(text);
      }

      function showQuick(mode = 'commands') {
        setMobileNav(false);
        setHeaderMenu(false);
        setModelMenu(false);
        setQuickMode(mode === 'files' || mode === 'shortcuts' ? mode : 'commands');
        setFileResults(null);
        setQuickIndex(0);
        setQuick('');
      }

      useEffect(() => {
        if (!fileSearch || quick === null || !connected) return;
        let active = true;
        const timer = setTimeout(async () => {
          const location = projectScope ? projectLocation(quick.trim(), binding?.workspace) : null;
          const { ok, value } = await post('mentions', { query: location?.path ?? quick.trim(), limit: 40, localOnly: true });
          if (!active) return;
          const files = ok && Array.isArray(value?.entries) ? value.entries.filter(entry =>
            ['file', 'dir'].includes(entry?.kind) && typeof entry.path === 'string') : null;
          setFileResults({ query: quick, files, line: location?.line, end: location?.end });
        }, quick ? 120 : 0);
        return () => { active = false; clearTimeout(timer); };
      }, [fileSearch, quick, connected, binding?.workspace, binding?.alias, projectScope]);

      function focusComposer() {
        composerRef.current?.focus();
      }

      function appendDraft(text) {
        const value = draft ? draft + '\n\n' + text : text;
        if (value.length > 12000) { setError({ code: 'invalid_message' }); return false; }
        setDraft(value);
        persistDraft(value);
        setPaletteDismissed(true);
        closeMention();
        focusComposer();
        return true;
      }

      function changeMode(enabled) {
        setPlanning(enabled);
        savePreference(planKey, enabled);
        focusComposer();
      }

      function goLatest() {
        stickToEnd.current = true;
        setShowJump(false);
        if (pane.current) pane.current.scrollTop = pane.current.scrollHeight;
      }

      function stepMatch(delta) {
        if (matches.length) setMatchIndex((activeMatch + delta + matches.length) % matches.length);
      }

      useLayoutEffect(() => {
        if (matchId === undefined) return;
        stickToEnd.current = false;
        pane.current?.querySelector('[data-match="true"]')?.scrollIntoView({ block: 'center' });
      }, [matchId, needle]);

      useEffect(() => {
        const keyDown = event => {
          if (event.isComposing || event.defaultPrevented || event.keyCode === 229) return;
          const key = event.key?.toLowerCase();
          const mod = event.metaKey || event.ctrlKey;
          const modal = confirm || settingsOpen || notesOpen || inputRequest || workspaceOpen || browse || worktreesOpen
            || lightbox || statusOpen || drawer || goalOpen;
          if (modal || !connected || !root.current?.isConnected || !root.current.getClientRects().length) return;
          if (event.target !== document.body && !root.current.contains(event.target)) return;
          if (key === 'escape') {
            if (quick !== null) { setQuick(null); focusComposer(); }
            else if (!project && findText !== null) { setFindText(null); focusComposer(); }
            else if (mobileNav) setMobileNav(false);
            return;
          }
          if (!mod || event.repeat) return;
          let action;
          if ((key === '/' || event.code === 'Slash') && !event.shiftKey && !event.altKey) {
            action = quick !== null && quickMode === 'shortcuts'
              ? () => { setQuick(null); focusComposer(); } : () => showQuick('shortcuts');
          }
          else if (key === 'p' && !event.shiftKey && !event.altKey) action = () => showQuick('files');
          else if ((!event.altKey && key === 'k') || (event.shiftKey && key === 'p')) action = quick === null ? showQuick : () => setQuick(null);
          else if (quick !== null) return;
          else if (event.ctrlKey && event.shiftKey && key === 'g' && changesCapable) action = changesOpen ? closeChanges : openChanges;
          else if (event.shiftKey && !event.altKey && key === 'e' && projectScope) {
            action = project ? closeProject : () => openProject(null);
          }
          else if (project?.target && !event.shiftKey && !event.altKey && (key === 'l'
            || (key === 'f' && event.target?.closest?.('.dshcb-files-pane')))) {
            action = () => root.current.querySelector(key === 'l' ? '.dshcb-jump-line' : '.dshcb-source-search [type=search]')?.select();
          }
          else if ((changesOpen || project) && root.current.clientWidth < 1060) return;
          else if (event.altKey && !event.shiftKey && event.code === 'KeyA' && pendingApproval) action = jumpToApproval;
          else if (event.altKey && !event.shiftKey && /^Digit[1-6]$/.test(event.code) && !blocked) {
            const id = live.snapshot?.recentThreads?.[Number(event.code.slice(-1)) - 1]?.id;
            if (id) action = () => {
              setMobileNav(false);
              if (id === binding?.threadId) goLatest();
              else void resume(id);
            };
          }
          else if (event.altKey && event.code === 'KeyP') action = () => togglePin(binding?.threadId);
          else if (event.altKey) return;
          else if (key === 'f' && !event.shiftKey) action = () => {
            setFindText(findText || '');
            setMatchIndex(0);
            root.current?.querySelector('.dshcb-find input')?.select();
          };
          else if (key === 'g' && findText !== null) action = () => stepMatch(event.shiftKey ? -1 : 1);
          else if (key === 'b') action = toggleNav;
          else if (key === 'n' && !event.shiftKey && !blocked) action = newChat;
          else if (key === ',') action = openSettings;
          else if (event.ctrlKey && event.shiftKey && key === 'm' && !blocked) action = () => setModelMenu(open => !open);
          if (action) { event.preventDefault(); action(); }
        };
        document.addEventListener('keydown', keyDown);
        return () => document.removeEventListener('keydown', keyDown);
      }, [connected, blocked, changesOpen, changesCapable, project, projectScope, quick, quickMode, pendingApproval?.id, findText, activeMatch, matches.length, nav,
        mobileNav, pins, binding?.threadId, confirm, settingsOpen, notesOpen, inputRequest, workspaceOpen, browse,
        worktreesOpen, lightbox, statusOpen, drawer, goalOpen]);

      useEffect(() => {
        const seedFromSnapshot = state => {
          if (!state || seeded.current) return;
          seeded.current = true;
          const savedConnections = state?.settings?.connections;
          const lastConnection = Array.isArray(savedConnections) && savedConnections.length
            ? savedConnections[0] : null;
          const seed = state.binding || lastConnection;
          const mode = !seed || seed.native === true;
          setAlias(seed?.alias || '');
          setWorkspace(seed?.workspace || '');
          setNative(mode);
          setApproval(seed?.approvalPolicy || (mode ? 'never' : 'untrusted'));
          setSandbox(seed?.sandbox || 'workspace-write');
        };
        const receive = state => {
          seedFromSnapshot(state);
          setSnapshot(state);
          setStreamError(live.streamError);
          setQueue(followUps.state);
          setPendingNotes(live.notesFor(state?.binding));
        };
        return live.subscribe(receive, t);
      }, []);

      useEffect(() => {
        if ((!statusOpen && !confirm && !lightbox && !workspaceOpen && !browse && !modelMenu
          && !settingsOpen && !notesOpen && !goalOpen && !changesOpen && !project && !worktreesOpen && !headerMenu
          && !inputRequest) || typeof document === 'undefined') return;
        const dismiss = event => {
          if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || quick !== null || mobileNav) return;
          // Escape only closes the topmost surface, never a whole stack at once.
          if (inputRequest) {
            if (!inputSubmitting) void cancelInputRequest();
            return;
          }
          if (notesOpen) { setNotesOpen(false); return; }
          if (settingsOpen) {
            closeSettings();
            return;
          }
          if (confirm) {
            setConfirm(null);
            return;
          }
          if (worktreesOpen) {
            closeWorktrees();
            return;
          }
          if (headerMenu) {
            setHeaderMenu(false);
            return;
          }
          if (browse) {
            closeBrowse();
            return;
          }
          if (workspaceOpen) {
            closeWorkspaceManager();
            return;
          }
          if (lightbox) {
            setLightbox(null);
            return;
          }
          if (modelMenu) {
            setModelMenu(false);
            return;
          }
          if (goalOpen) {
            setGoalOpen(false);
            return;
          }
          if (statusOpen) setStatusOpen(false);
          else if (project) { closeProject(); focusComposer(); }
          else if (findText === null && changesOpen && changesState.reviewForm) setReviewForm(null);
          else if (findText === null && changesOpen) closeChanges();
        };
        document.addEventListener('keydown', dismiss);
        return () => document.removeEventListener('keydown', dismiss);
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [statusOpen, confirm, lightbox, workspaceOpen, browse, modelMenu, settingsOpen, goalOpen,
        changesOpen, Boolean(changesState.reviewForm), project, worktreesOpen, headerMenu, inputRequest?.id, inputSubmitting,
        quick, mobileNav, findText, notesOpen]);

      useEffect(() => {
        // Clicking outside the model/effort popover dismisses it.
        if (!modelMenu || typeof document === 'undefined') return;
        const dismiss = event => {
          const target = event?.target;
          if (target?.closest?.('.dshcb-model-wrap')) return;
          setModelMenu(false);
        };
        document.addEventListener('mousedown', dismiss);
        return () => document.removeEventListener('mousedown', dismiss);
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [modelMenu]);

      useEffect(() => {
        // Clicking outside the goal popover dismisses it.
        if (!goalOpen || typeof document === 'undefined') return;
        const dismiss = event => {
          const target = event?.target;
          if (target?.closest?.('.dshcb-goal-wrap')) return;
          setGoalOpen(false);
        };
        document.addEventListener('mousedown', dismiss);
        return () => document.removeEventListener('mousedown', dismiss);
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [goalOpen]);

      useEffect(() => {
        // Clicking outside the header menu dismisses it.
        if (!headerMenu || typeof document === 'undefined') return;
        const dismiss = event => {
          const target = event?.target;
          if (target?.closest?.('.dshcb-header-menu-wrap')) return;
          setHeaderMenu(false);
        };
        document.addEventListener('mousedown', dismiss);
        return () => document.removeEventListener('mousedown', dismiss);
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [headerMenu]);

      useEffect(() => {
        // Reset per-question drafts whenever Codex opens a new input request.
        setInputAnswers({});
        setInputOther({});
        setInputError(null);
        setInputSubmitting(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [inputRequest?.id]);

      useEffect(() => {
        if (!inputRequest?.id || typeof document === 'undefined') return;
        const node = inputModal.current;
        const first = node?.querySelector?.('textarea, input, select, button');
        try { first?.focus?.(); } catch { /* progressive enhancement */ }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [inputRequest?.id]);

      useEffect(() => {
        if (typeof document === 'undefined' || (!changesOpen && !worktreesOpen)) return;
        const node = changesOpen ? changesDrawer.current : worktreesModal.current;
        const first = node?.querySelector?.('input, select, textarea, button:not([disabled])');
        try { first?.focus?.(); } catch { /* progressive enhancement */ }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [changesOpen, worktreesOpen]);

      useLayoutEffect(() => {
        if (!changesOpen || !changesState.selected) return;
        changesDrawer.current?.querySelector('.dshcb-change-row[data-selected=true]')
          ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }, [changesOpen, changesState.selected]);

      useEffect(() => {
        // Fetch the thread goal once per connection when the host advertises goals.
        if (!connected || !binding?.threadId) return;
        if (!Array.isArray(capabilities.slash) || !capabilities.slash.includes('goal')) return;
        const key = String(snapshot?.connectionId ?? '') + '|' + String(binding.threadId);
        if (goalSyncKey.current === key) return;
        goalSyncKey.current = key;
        void post('goal', { action: 'get' }).then(result => {
          if (result.ok) mergeGoal(result.value);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [connected, binding?.threadId, snapshot?.connectionId, capabilities.slash]);

      useEffect(() => {
        // A thread can change without a new connection or working directory.
        const key = changesCapable ? JSON.stringify([snapshot?.connectionId, noteScope]) : null;
        const completed = changesWereBusy.current && !busy;
        changesWereBusy.current = busy;
        if (completed) refreshProject();
        if (changesAutoKey.current === key) {
          if (completed && key && !changesState.actionBusy) void refreshChanges(changesOpen);
          return;
        }
        changesAutoKey.current = key;
        const seq = ++changesSeq.current;
        diffSeq.current++;
        setChangesOpen(false);
        setChangesState({ status: null, loading: false, selected: null, diff: null, actionBusy: null });
        setConfirm(current => current?.kind === 'revert' ? null : current);
        if (!key) return;
        void post('changes', { op: 'status' }).then(result => {
          if (!result.ok || changesSeq.current !== seq) return;
          const status = result.value?.status;
          if (status && typeof status === 'object') {
            setChangesState(current => ({ ...current, status, loading: false, failed: false }));
          }
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [changesCapable, snapshot?.connectionId, noteScope, busy]);

      useEffect(() => {
        // Focus the first control when the settings dialog opens and return focus on close.
        if (typeof document === 'undefined') return;
        if (!settingsOpen) return;
        const node = settingsModal.current;
        const first = node?.querySelector?.('select, button:not([disabled])');
        try { first?.focus?.(); } catch { /* progressive enhancement */ }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [settingsOpen]);

      useEffect(() => {
        // Track which items were replayed by the host so history never animates like live
        // streamed text. Reset on every connection or conversation switch.
        const key = String(connected ? snapshot?.connectionId ?? '' : '')
          + '|' + String(binding?.threadId ?? '');
        if (historyKey.current !== key) {
          historyKey.current = key;
          historyIds.current = new Set();
          wasHistoryLoading.current = false;
        }
        const items = Array.isArray(snapshot?.items) ? snapshot.items : [];
        const state = snapshot?.history;
        if (!state || typeof state !== 'object') return;
        if (state.loaded === false) {
          for (const item of items) {
            if (item && typeof item.id === 'string') historyIds.current.add(item.id);
          }
          return;
        }
        if (state.loaded === true && !wasHistoryLoading.current) {
          wasHistoryLoading.current = true;
          for (const item of items) {
            if (item && typeof item.id === 'string') historyIds.current.add(item.id);
          }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [snapshot?.connectionId, binding?.threadId, snapshot?.history?.loaded, snapshot?.items, connected]);


      useEffect(() => {
        if (!drawer || !connected || mcpAutoLoaded.current || snapshot?.mcp != null) return;
        mcpAutoLoaded.current = true;
        void loadMcp();
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [drawer, connected, snapshot?.mcp]);

      const connectionId = connected ? snapshot.connectionId : null;
      const refreshing = isBusy('refresh');
      const previewConnection = useRef(null);
      useEffect(() => {
        // A dropped live link must not leave a lightbox floating over the reconnect banner.
        if (!connected) setLightbox(null);
      }, [connected]);
      useEffect(() => {
        if (!connectionId) return;
        if (previewConnection.current === connectionId) return;
        previewConnection.current = connectionId;
        // Previews are only valid for the connection that received them.
        setImagePreviews([]);
        setLightbox(null);
      }, [connectionId]);
      useEffect(() => {
        // Opening the panel should restore the last configuration by itself instead of
        // asking the user to press Connect again. One attempt per panel mount only, and
        // never while a connection, reconnect, or stream failure is in flight.
        if (autoConnect.current || !snapshot || streamError) return;
        if (snapshot.status !== 'disconnected') return;
        const lastSaved = Array.isArray(snapshot?.settings?.connections) && snapshot.settings.connections.length
          ? snapshot.settings.connections[0] : null;
        const seed = snapshot.binding || lastSaved;
        if (!seed || !seed.alias || !seed.workspace) {
          autoConnect.current = 'done';
          return;
        }
        // The restored binding carries the conversation, but policies, model, and effort
        // may only be recorded on the saved connection that produced it.
        const matching = seed === lastSaved ? null
          : (snapshot.settings?.connections ?? []).find(entry => entry
            && entry.alias === seed.alias && entry.workspace === seed.workspace) ?? null;
        autoConnect.current = 'attempting';
        void connect({
          alias: seed.alias, workspace: seed.workspace, native: seed.native === true,
          approvalPolicy: seed.approvalPolicy ?? matching?.approvalPolicy,
          sandbox: seed.sandbox ?? matching?.sandbox,
          model: seed.model ?? matching?.model, effort: seed.effort ?? matching?.effort, fresh: false,
        }).finally(() => {
          autoConnect.current = 'done';
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [snapshot, streamError]);

      useEffect(() => {
        if (!connectionId) {
          refreshedConnection.current = null;
          mcpAutoLoaded.current = false;
          setDrawer(null);
          setMcpState(null);
          setThreadMenu(null);
          setStatusOpen(false);
          setConfirm(null);
          setDragging(false);
          return;
        }
        if (refreshedConnection.current === connectionId || refreshing) return;
        refreshedConnection.current = connectionId;
        void request('refresh');
        // A new connection needs fresh server data even if it has cached models.
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [connectionId, refreshing]);

      useEffect(() => {
        if (typeof binding?.approvalPolicy === 'string' && binding.approvalPolicy) setApproval(binding.approvalPolicy);
        if (typeof binding?.sandbox === 'string' && binding.sandbox) setSandbox(binding.sandbox);
        // Codex can move the live policy when a different thread or mode is resumed.
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [binding?.approvalPolicy, binding?.sandbox]);

      useEffect(() => {
        const saved = snapshot?.settings?.autoApprove;
        if (typeof saved === 'boolean') setAutoApprove(saved);
      }, [snapshot?.settings?.autoApprove]);

      useEffect(() => {
        // Drafts belong to a conversation, so restore the right one when it changes.
        const key = composerDraftKey();
        setPlanning(readPreference(planKey, false) === true);
        setFindText(null);
        setQuick(null);
        setShowJump(false);
        const threadNow = typeof binding?.threadId === 'string' ? binding.threadId : '';
        const threadBefore = lastThread.current;
        lastThread.current = threadNow;
        const previousKey = draftKey.current;
        draftKey.current = key;
        // The conversation id of a brand-new chat only arrives after its first send. Text
        // typed while that send was in flight belongs to the new conversation, so migrate
        // it under the new draft key instead of replacing it with the (empty) stored draft.
        const firstThread = threadBefore === '' && threadNow !== '';
        if (firstThread && draft.trim()) {
          writeStoredDraft(key, draft);
          if (previousKey) writeStoredDraft(previousKey, '');
        } else {
          setDraft(readStoredDraft(key));
        }
        closeMention();
        setModelMenu(false);
        // Only a real conversation switch drops queued follow-ups. A brand-new thread id
        // that appears after the first send of a new chat must not eat a queue built
        // while that turn was running.
        const switched = threadBefore !== null && threadBefore !== threadNow
          && !(threadBefore === '' && threadNow !== '');
        if (switched) {
          setAttachments([]);
          setAttachmentError(null);
          setCommandNotices([]);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [binding?.threadId, binding?.alias, binding?.workspace, planKey]);

      useEffect(() => {
        if (busy) return;
        // The follow-up gesture only matters while a turn is running; forget it afterwards.
        setFollowUpMode(clientSettings.followUpDefault === 'steer' ? 'steer' : 'queue');
      }, [busy, clientSettings.followUpDefault]);

      useEffect(() => {
        if (queue.images) mergeImagePreviews(queue.images);
      }, [queue.images]);

      useEffect(() => {
        // Recover exhausted retries only into an empty composer. Newer drafts take priority.
        if (!queue.failed || draft || attachments.length || !connected || queue.editing) return;
        const first = queued[0];
        if (first?.id !== queue.failed || readStoredDraft(composerDraftKey())) return;
        if (first.attempts <= MAX_QUEUE_RETRIES || !['turn_busy', 'turn_failed'].includes(queue.error?.code)) return;
        restoreComposerInput(first.text, first.entries);
        followUps.remove(first.id);
        pushNotice(t('queueFailed'), 'error');
      }, [queue.failed, connected]);

      useEffect(() => {
        // Clicking outside the mention popup dismisses it.
        if (!mention || typeof document === 'undefined') return;
        const dismiss = event => {
          const target = event?.target;
          if (target?.closest?.('.dshcb-mention') || target?.closest?.('.dshcb-compose-area')) return;
          closeMention();
        };
        document.addEventListener('mousedown', dismiss);
        return () => document.removeEventListener('mousedown', dismiss);
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [mention]);

      useEffect(() => {
        // Remember how long a reasoning block ran so the collapsed summary can show it.
        const items = Array.isArray(snapshot?.items) ? snapshot.items : [];
        const durations = {};
        for (const item of items) {
          if (!item || item.kind !== 'reasoning' || typeof item.id !== 'string') continue;
          if (item.status === 'running') {
            if (!reasoningStart.current[item.id]) reasoningStart.current[item.id] = Date.now();
          } else if (reasoningStart.current[item.id] && reasoningElapsed[item.id] === undefined) {
            durations[item.id] = Math.max(1, Math.round((Date.now() - reasoningStart.current[item.id]) / 1000));
          }
        }
        if (!Object.keys(durations).length) return;
        setReasoningElapsed(current => {
          const next = { ...current };
          let changed = false;
          for (const [id, seconds] of Object.entries(durations)) {
            if (next[id] === undefined) {
              next[id] = seconds;
              changed = true;
            }
          }
          return changed ? next : current;
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [snapshot?.items]);

      useLayoutEffect(() => {
        const view = pane.current;
        if (view && reconnectView) {
          // Keep the dropped conversation on screen, pinned to its latest message.
          if (!wasReconnecting.current) view.scrollTop = view.scrollHeight;
          wasReconnecting.current = true;
          wasConnected.current = connected;
          return;
        }
        wasReconnecting.current = false;
        if (view && connected && (stickToEnd.current || !wasConnected.current)) {
          view.scrollTop = view.scrollHeight;
        }
        // Once the replayed history has been rendered, pin the view to the newest message so
        // a restored conversation opens at its end instead of its beginning. Only on the
        // loading→complete transition, so scrolling up afterwards is never hijacked.
        if (view && connected && historyComplete && !wasHistoryComplete.current) {
          view.scrollTop = view.scrollHeight;
          stickToEnd.current = true;
        }
        if (!connected || historyLoading) wasHistoryComplete.current = false;
        else if (historyComplete) wasHistoryComplete.current = true;
        if (view && !connected && wasConnected.current) view.scrollTop = 0;
        wasConnected.current = connected;
      }, [snapshot, connected, reconnectView, historyComplete, historyLoading]);

      async function request(action, data = {}, options = {}) {
        if (inFlight.current.has(action)) return null;
        inFlight.current.add(action);
        setBusyActions(list => list.includes(action) ? list : [...list, action]);
        setError(null);
        try {
          const { ok, value } = await post(action, data);
          if (!ok) {
            if (typeof options.onError === 'function') options.onError(value);
            if (options.notice) pushNotice(errorText(t, value), 'error');
            else setError(value);
            return null;
          }
          return value;
        } finally {
          inFlight.current.delete(action);
          setBusyActions(list => list.filter(entry => entry !== action));
        }
      }

      function requestedPolicy(mode) {
        const approvalPolicy = mode ? 'never'
          : (typeof approval === 'string' && approval ? approval : 'untrusted');
        // Native mode only exposes workspace-write sandboxing in Codex today.
        const sandboxMode = mode
          ? 'workspace-write'
          : (typeof sandbox === 'string' && sandbox ? sandbox : 'workspace-write');
        return { approvalPolicy, sandbox: sandboxMode };
      }

      async function connect(overrides = {}) {
        const host = String(overrides.alias ?? alias).trim();
        const root = String(overrides.workspace ?? workspace).trim();
        const mode = typeof overrides.native === 'boolean' ? overrides.native : native;
        if (!host || !root) return;
        const policy = requestedPolicy(mode);
        const approvalPolicy = !mode && typeof overrides.approvalPolicy === 'string' && overrides.approvalPolicy
          ? overrides.approvalPolicy : policy.approvalPolicy;
        const requestedSandbox = mode ? policy.sandbox
          : (typeof overrides.sandbox === 'string' && overrides.sandbox ? overrides.sandbox : policy.sandbox);
        const value = await request('connect', {
          alias: host, workspace: root, native: mode, approvalPolicy, sandbox: requestedSandbox,
          ...(typeof overrides.model === 'string' && overrides.model ? { model: overrides.model } : {}),
          ...(typeof overrides.effort === 'string' && overrides.effort ? { effort: overrides.effort } : {}),
          ...(overrides.fresh ? { fresh: true } : {}),
        });
        if (value) {
          setAlias(host);
          setWorkspace(root);
          setNative(mode);
          if (!mode) {
            if (typeof overrides.approvalPolicy === 'string' && overrides.approvalPolicy) setApproval(overrides.approvalPolicy);
            if (typeof overrides.sandbox === 'string' && overrides.sandbox) setSandbox(overrides.sandbox);
          }
          stickToEnd.current = true;
        }
        return value;
      }

      async function retryReconnect() {
        const host = String(binding?.alias ?? alias).trim();
        const root = String(binding?.workspace ?? workspace).trim();
        if (!host || !root || inFlight.current.has('connect')) return;
        await connect({
          alias: host, workspace: root, native: binding?.native === true, fresh: false,
          model: binding?.model, effort: binding?.effort,
          approvalPolicy: binding?.approvalPolicy, sandbox: binding?.sandbox,
        });
      }

      function composerDraftKey() {
        const threadId = typeof binding?.threadId === 'string' && binding.threadId ? binding.threadId : '';
        const host = (typeof binding?.alias === 'string' && binding.alias) || alias || '';
        const root = (typeof binding?.workspace === 'string' && binding.workspace) || workspace || '';
        return 'dshcb:draft:' + (threadId || [host, root].filter(Boolean).join('@') || 'unsaved');
      }

      function persistDraft(value) {
        if (!draftKey.current) draftKey.current = composerDraftKey();
        writeStoredDraft(draftKey.current, value);
      }

      function closeMention() {
        mentionSeq.current += 1;
        if (mentionTimer.current && typeof clearTimeout === 'function') clearTimeout(mentionTimer.current);
        mentionTimer.current = null;
        setMention(null);
      }

      function clearComposerInput() {
        setDraft('');
        writeStoredDraft(draftKey.current || composerDraftKey(), '');
        setAttachments([]);
        setAttachmentError(null);
        setPaletteDismissed(false);
        setPaletteIndex(0);
        closeMention();
      }

      function restoreComposerInput(text, entries) {
        if (text) {
          setDraft(current => (current.trim() ? current : text));
          writeStoredDraft(draftKey.current || composerDraftKey(), text);
        }
        if (Array.isArray(entries) && entries.length) {
          setAttachments(current => {
            const known = new Set(current.map(entry => entry.id));
            return [...entries.filter(entry => !known.has(entry.id)), ...current];
          });
        }
      }

      async function sendPayload(text, images, options = {}) {
        stickToEnd.current = true;
        setAttachmentError(null);
        const files = Array.isArray(options.files) ? options.files : [];
        const value = await request('send', {
          ...(options.mode ? { mode: options.mode } : planSupported ? { mode: planning ? 'plan' : 'default' } : {}),
          ...(text ? { text } : {}),
          ...(images && images.length ? { images } : {}),
          ...(files.length ? { files } : {}),
        });
        if (value) {
          mergeImagePreviews(value.images);
          return true;
        }
        // A failed action must never cost the user their draft.
        if (options.restoreText || options.restoreEntries?.length) {
          restoreComposerInput(options.restoreText || '', options.restoreEntries);
        }
        return false;
      }

      function enqueueMessage(text, images, files, entries, { preserveDraft = false, uncertain } = {}) {
        const item = {
          id: 'queued-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
          text, images, files, entries,
          collaboration: planSupported ? (planning ? 'plan' : 'default') : undefined,
        };
        if (followUps.add(item, binding, uncertain) && !preserveDraft) clearComposerInput();
      }

      async function steerMessage(text, entries) {
        // True steering: the host folds the text into the running turn. There is no
        // stop-then-queue fallback on success, and no queued chip.
        clearComposerInput();
        stickToEnd.current = true;
        let failure;
        const expected = snapshot.turnId ? { connectionId, threadId: binding.threadId, turnId: snapshot.turnId } : undefined;
        const value = await request('steer', { text, expected }, {
          notice: true, onError: error => { failure = error; },
        });
        if (value) return;
        // A lost response could mean the steer already landed. Only queue automatically
        // when the host explicitly rejected it because the turn has ended.
        enqueueMessage(text, [], [], entries, {
          preserveDraft: true, uncertain: failure?.code === 'not_running' ? null : failure || { code: 'operation_failed' },
        });
      }

      async function submitComposer() {
        if (!connected || streamError || queue.sending || queue.steering || controlBusy || isBusy('steer')) return;
        const text = draft.trim();
        const entries = attachments;
        const images = entries.filter(entry => entry.kind !== 'text')
          .map(entry => ({ name: entry.name, mime: entry.mime, dataUrl: entry.dataUrl }));
        const files = entries.filter(entry => entry.kind === 'text')
          .map(entry => ({ name: entry.name, text: typeof entry.text === 'string' ? entry.text : '' }));
        if (!text && !images.length && !files.length) return;
        if (!busy) {
          if (!images.length && !files.length && text.startsWith('/')) {
            const exact = text.slice(1).split(/\s+/)[0].toLowerCase();
            if (availableCommands().includes(exact)) {
              await executeCommand(exact);
              return;
            }
          }
          if (paletteOpen && slashMatches.length) {
            await executeCommand(slashMatches[paletteSelection]);
            return;
          }
        }
        if (busy) {
          // Steering only carries text (the app-server turn/steer input); attachments keep
          // the regular queued follow-up path so nothing is silently dropped.
          if (followUpMode === 'steer' && steerSupported && text && !images.length && !files.length) {
            await steerMessage(text, entries);
            return;
          }
          enqueueMessage(text, images, files, entries);
          return;
        }
        if (controlBusy || isBusy('send')) return;
        clearComposerInput();
        await sendPayload(text, images, { restoreText: text, restoreEntries: entries, files });
      }

      function scheduleMentionFetch(query, tokenStart, seq) {
        if (mentionTimer.current && typeof clearTimeout === 'function') clearTimeout(mentionTimer.current);
        const run = () => {
          mentionTimer.current = null;
          void fetchMentions(query, tokenStart, seq);
        };
        if (typeof setTimeout === 'function') mentionTimer.current = setTimeout(run, 150);
        else run();
      }

      async function fetchMentions(query, tokenStart, seq) {
        const { ok, value } = await post('mentions', { query });
        setMention(current => {
          // Only the newest request for the current token may apply; an older query that
          // resolves late must never overwrite fresher suggestions.
          if (!current || current.seq !== seq || current.tokenStart !== tokenStart) return current;
          if (!ok) return { ...current, loading: false, failed: true, entries: [], plugins: [] };
          return {
            ...current, loading: false, failed: false,
            entries: Array.isArray(value?.entries) ? value.entries : [],
            plugins: Array.isArray(value?.plugins) ? value.plugins : [],
          };
        });
      }

      function syncMention(value, cursor) {
        const text = String(value ?? '');
        const caret = Number.isInteger(cursor) ? Math.max(0, Math.min(cursor, text.length)) : text.length;
        const match = /(^|\s)@([^\s@]*)$/.exec(text.slice(0, caret));
        if (!match || !connected) {
          if (mention) closeMention();
          return;
        }
        const query = match[2];
        const tokenStart = caret - query.length - 1;
        const sameToken = Boolean(mention && mention.tokenStart === tokenStart);
        mentionSeq.current += 1;
        const seq = mentionSeq.current;
        if (!query) {
          // A bare @ lists nothing: skip the host round-trip until the user types a query.
          if (mentionTimer.current && typeof clearTimeout === 'function') clearTimeout(mentionTimer.current);
          mentionTimer.current = null;
          setMention({
            tokenStart, end: caret, query, seq, selected: 0, loading: false, failed: false,
            entries: [], plugins: [],
          });
          return;
        }
        setMention(current => ({
          tokenStart, end: caret, query, seq, selected: 0, loading: true, failed: false,
          entries: sameToken ? (current?.entries ?? []) : [],
          plugins: sameToken ? (current?.plugins ?? []) : [],
        }));
        scheduleMentionFetch(query, tokenStart, seq);
      }

      function insertMention(option) {
        if (!mention || !option) return;
        const token = mentionInsertToken(option);
        const next = draft.slice(0, mention.tokenStart) + token + ' ' + draft.slice(mention.end);
        const caret = mention.tokenStart + token.length + 1;
        setDraft(next);
        persistDraft(next);
        closeMention();
        setPaletteDismissed(true);
        if (typeof setTimeout === 'function') {
          setTimeout(() => {
            const element = composerRef.current;
            if (!element) return;
            try {
              element.focus();
              if (typeof element.setSelectionRange === 'function') element.setSelectionRange(caret, caret);
            } catch {
              // Selection is a progressive enhancement.
            }
          }, 0);
        }
      }

      function mergeImagePreviews(images) {
        if (!Array.isArray(images)) return;
        const fresh = images
          .filter(entry => entry && typeof entry.id === 'string' && entry.id
            && typeof entry.preview === 'string' && entry.preview)
          .map(entry => ({ id: entry.id, preview: entry.preview }));
        if (!fresh.length) return;
        setImagePreviews(current => {
          const freshIds = new Set(fresh.map(entry => entry.id));
          // Keep the most recent 8 previews; older data URLs are dropped to bound memory.
          return [...current.filter(entry => !freshIds.has(entry.id)), ...fresh].slice(-8);
        });
      }

      async function probeAlias(value = alias) {
        const host = String(value ?? '').trim();
        if (!host || inFlight.current.has('probe')) return;
        inFlight.current.add('probe');
        setBusyActions(list => list.includes('probe') ? list : [...list, 'probe']);
        setProbe({ loading: true, alias: host });
        try {
          const { ok, value: result } = await post('probe', { alias: host });
          if (!ok) {
            setProbe({
              ok: false, alias: host, message: result?.message || result?.detail || '',
              hint: result?.hint || '', code: result?.code || 'probe_failed',
            });
          } else {
            setProbe({
              ok: result?.ok !== false, alias: host,
              version: typeof result?.version === 'string' ? result.version : '',
              loggedIn: result?.loggedIn === true,
              ssh: result?.ssh && typeof result.ssh === 'object' ? result.ssh : null,
            });
          }
        } finally {
          inFlight.current.delete('probe');
          setBusyActions(list => list.filter(entry => entry !== 'probe'));
        }
      }

      function readAttachment(file) {
        return new Promise(resolve => {
          try {
            const reader = new FileReader();
            reader.onload = () => {
              const result = typeof reader.result === 'string' ? reader.result : '';
              if (!result.startsWith('data:')) {
                resolve(null);
                return;
              }
              resolve({
                id: 'image-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
                kind: 'image',
                name: typeof file.name === 'string' && file.name ? file.name : t('image'),
                mime: typeof file.type === 'string' ? file.type : 'image/*',
                dataUrl: result,
                size: Number.isFinite(file.size) ? file.size : 0,
              });
            };
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          } catch {
            resolve(null);
          }
        });
      }

      async function readTextAttachment(file) {
        const text = await readFileText(file);
        if (typeof text !== 'string') return { error: 'fileUnsupported' };
        if (looksBinaryText(text)) return { error: 'fileUnsupported' };
        return {
          entry: {
            id: 'file-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
            kind: 'text',
            name: typeof file.name === 'string' && file.name ? file.name : t('filesOnly'),
            mime: 'text/plain',
            size: Number.isFinite(file.size) ? file.size : text.length,
            text: text.slice(0, MAX_TEXT_FILE_BYTES),
          },
        };
      }

      function addFiles(input) {
        const task = attachmentLock.then(() => addFilesLocked(input));
        attachmentLock = task.catch(() => {});
        return task;
      }

      async function addFilesLocked(input) {
        if (!connected) return;
        const files = Array.from(input ?? []).filter(Boolean);
        if (!files.length) return;
        let failure = null;
        const currentImages = attachments.filter(entry => entry.kind !== 'text');
        const currentTexts = attachments.filter(entry => entry.kind === 'text');
        let imageCount = currentImages.length;
        let imageBytes = currentImages.reduce((sum, entry) => sum + (Number(entry.size) || 0), 0);
        let textCount = currentTexts.length;
        let textBytes = currentTexts.reduce((sum, entry) => sum + (Number(entry.size) || 0), 0);
        const imageCandidates = [];
        const textCandidates = [];
        for (const file of files) {
          const mime = typeof file.type === 'string' ? file.type : '';
          const size = Number.isFinite(file.size) ? file.size : 0;
          if (mime.startsWith('image/')) {
            if (imageCount >= MAX_IMAGES) { failure = failure || 'imageLimit'; continue; }
            if (size > MAX_IMAGE_BYTES || imageBytes + size > MAX_IMAGE_TOTAL) {
              failure = failure || 'imageTooLarge';
              continue;
            }
            imageCandidates.push(file);
            imageCount += 1;
            imageBytes += size;
            continue;
          }
          // Text attachments: known text types, plus a best-effort read for other files
          // (dropped files may have no useful MIME type). Binary content is rejected below.
          const likelyText = isTextFileCandidate(file);
          if (!likelyText && !(typeof file.text === 'function' && size <= MAX_TEXT_FILE_BYTES)) {
            failure = failure || 'fileUnsupported';
            continue;
          }
          if (size > MAX_TEXT_FILE_BYTES) {
            failure = failure || (likelyText ? 'fileTooLarge' : 'fileUnsupported');
            continue;
          }
          if (textCount >= MAX_TEXT_FILES) { failure = failure || 'fileLimit'; continue; }
          if (textBytes + size > MAX_TEXT_TOTAL) { failure = failure || 'fileTotal'; continue; }
          textCandidates.push(file);
          textCount += 1;
          textBytes += size;
        }
        if (!imageCandidates.length && !textCandidates.length) {
          setAttachmentError(failure || 'fileUnsupported');
          return;
        }
        const imageLoaded = imageCandidates.length && typeof FileReader === 'function'
          ? (await Promise.all(imageCandidates.map(file => readAttachment(file)))).filter(Boolean)
          : [];
        if (imageCandidates.length && imageLoaded.length < imageCandidates.length) {
          failure = failure || 'imageInvalid';
        }
        const textLoaded = [];
        for (const file of textCandidates) {
          const result = await readTextAttachment(file);
          if (result?.entry) textLoaded.push(result.entry);
          else failure = failure || result?.error || 'fileUnsupported';
        }
        if (draftKey.current !== composerDraftKey()) return;
        if (!imageLoaded.length && !textLoaded.length) {
          setAttachmentError(failure || 'fileUnsupported');
          return;
        }
        setAttachments(list => {
          // Re-apply the limits against the latest list: two overlapping drops each passed
          // validation against an older snapshot, and the serialized intake still merges both.
          const next = [...list, ...imageLoaded, ...textLoaded];
          const counts = { image: 0, text: 0 };
          const bytes = { image: 0, text: 0 };
          const kept = [];
          for (const entry of next) {
            const kind = entry.kind === 'text' ? 'text' : 'image';
            const size = Number(entry.size) || 0;
            const maxCount = kind === 'text' ? MAX_TEXT_FILES : MAX_IMAGES;
            const maxBytes = kind === 'text' ? MAX_TEXT_TOTAL : MAX_IMAGE_TOTAL;
            if (counts[kind] >= maxCount || bytes[kind] + size > maxBytes) continue;
            counts[kind] += 1;
            bytes[kind] += size;
            kept.push(entry);
          }
          return kept;
        });
        setAttachmentError(failure);
      }

      function removeAttachment(id) {
        setAttachments(list => list.filter(entry => entry.id !== id));
        setAttachmentError(null);
      }

      function updateClientSettings(patch) {
        const next = { ...clientSettings, ...patch };
        setClientSettings(next);
        writeClientSettings(next);
        if (typeof patch.followUpDefault === 'string') {
          setFollowUpMode(patch.followUpDefault === 'steer' ? 'steer' : 'queue');
        }
      }

      function openSettings() {
        setSettingsOpen(true);
      }

      function closeSettings() {
        setSettingsOpen(false);
        try {
          settingsButton.current?.focus?.();
        } catch {
          // Focus restoration is a progressive enhancement.
        }
      }

      async function toggleNotifications() {
        if (!notificationsSupported) return;
        if (clientSettings.notifications) {
          updateClientSettings({ notifications: false });
          return;
        }
        if (notificationsDenied) return;
        let permission = 'denied';
        try {
          const result = await Notification.requestPermission();
          permission = typeof result === 'string' ? result
            : (typeof Notification.permission === 'string' ? Notification.permission : 'denied');
        } catch {
          permission = 'denied';
        }
        const normalized = permission === 'granted' ? 'granted' : permission === 'denied' ? 'denied' : 'default';
        setNotificationPermission(normalized);
        if (normalized === 'granted') updateClientSettings({ notifications: true });
      }

      function mergeGoal(value) {
        if (!value || typeof value !== 'object' || !Object.hasOwn(value, 'goal')) return;
        const next = value.goal && typeof value.goal === 'object' ? value.goal : null;
        setSnapshot(current => (current ? { ...current, goal: next } : current));
      }

      function openGoalEditor() {
        const current = goal && typeof goal === 'object' ? goal : null;
        setGoalObjective(typeof current?.objective === 'string' ? current.objective : '');
        setGoalStatusValue(typeof current?.status === 'string'
          && ['active', 'paused', 'complete'].includes(current.status) ? current.status : 'active');
        setGoalBudget(Number.isFinite(current?.tokenBudget) && current.tokenBudget > 0
          ? String(current.tokenBudget) : '');
        setGoalError(null);
        setGoalOpen(true);
      }

      function closeGoalEditor() {
        setGoalOpen(false);
        setGoalError(null);
      }

      async function refreshGoal() {
        if (goalBusy) return;
        setGoalBusy(true);
        const { ok, value } = await post('goal', { action: 'get' });
        setGoalBusy(false);
        if (!ok) {
          setGoalError(errorText(t, value));
          return;
        }
        mergeGoal(value);
        const current = value?.goal && typeof value.goal === 'object' ? value.goal : null;
        if (current) {
          setGoalObjective(typeof current.objective === 'string' ? current.objective : '');
          setGoalStatusValue(typeof current.status === 'string'
            && ['active', 'paused', 'complete'].includes(current.status) ? current.status : 'active');
          setGoalBudget(Number.isFinite(current.tokenBudget) && current.tokenBudget > 0
            ? String(current.tokenBudget) : '');
        }
        setGoalError(null);
      }

      async function saveGoal() {
        if (goalBusy) return;
        const objective = goalObjective.trim();
        if (!objective) {
          setGoalError(t('goalObjectiveRequired'));
          return;
        }
        if (objective.length > 4000) {
          setGoalError(t('goalObjectiveTooLong'));
          return;
        }
        let tokenBudget;
        if (String(goalBudget).trim()) {
          const parsed = Number(String(goalBudget).trim());
          if (!Number.isFinite(parsed) || parsed <= 0) {
            setGoalError(t('goalBudgetInvalid'));
            return;
          }
          tokenBudget = Math.floor(parsed);
        }
        setGoalBusy(true);
        setGoalError(null);
        const body = { action: 'set', objective, status: goalStatusValue };
        if (tokenBudget !== undefined) body.tokenBudget = tokenBudget;
        const { ok, value } = await post('goal', body);
        setGoalBusy(false);
        if (!ok) {
          setGoalError(errorText(t, value));
          return;
        }
        mergeGoal(value);
        setGoalOpen(false);
        pushNotice(t('goalSaved'));
      }

      async function clearGoal() {
        if (goalBusy) return;
        setGoalBusy(true);
        const { ok, value } = await post('goal', { action: 'clear' });
        setGoalBusy(false);
        if (!ok) {
          setGoalError(errorText(t, value));
          return;
        }
        mergeGoal(value);
        setGoalOpen(false);
        pushNotice(t('goalCleared'));
      }

      function gitOrigin(selection) {
        return selection?.staged ? 'changesStaged' : selection?.untracked ? 'changesUntracked' : 'changesUnstaged';
      }

      function gitEntries(status, origin) {
        const key = { changesStaged: 'staged', changesUnstaged: 'unstaged', changesUntracked: 'untracked' }[origin];
        return Array.isArray(status?.[key]) ? status[key] : [];
      }

      function turnRevision(revision) {
        return (snapshot?.diff?.turnId || '') + ':' + revision;
      }

      useEffect(() => {
        if (!pendingNotes?.length || !connected || !binding?.threadId) return;
        const selected = changesState.selected;
        const revised = pendingNotes.map(note => {
          let earlier = note.earlier;
          if (note.origin === 'recentPatch' && snapshot.diff) {
            const file = patchFiles.find(entry => entry.path === note.path);
            earlier = !file || turnRevision(file.revision) !== note.revision;
          } else if (changesState.status && note.origin !== 'recentPatch') {
            if (!gitEntries(changesState.status, note.origin).some(entry => entry?.path === note.path)) earlier = true;
            else if (note.origin === gitOrigin(selected) && note.path === selected?.path && changesState.diff) {
              earlier = note.revision !== gitDocument?.revision;
            }
          }
          return Boolean(earlier) === Boolean(note.earlier) ? note : { ...note, earlier };
        });
        if (revised.some((note, i) => note !== pendingNotes[i])) live.updateNotes(binding, revised);
      }, [pendingNotes, noteScope, connected, gitDocument, changesState.diff, changesState.status, patchFiles, snapshot?.diff?.turnId]);

      function updateNote(id, change) {
        const current = live.notesFor(binding) ?? [];
        const next = change ? current.map(entry => entry.id === id ? { ...entry, ...change } : entry)
          : current.filter(entry => entry.id !== id);
        live.updateNotes(binding, next);
        if (!next.length) setNotesOpen(false);
      }

      function beginNote(anchor) {
        const old = notes.find(entry => entry.id === anchor.id);
        if (old) updateNote(old.id, { draft: old.draft ?? old.text });
        else live.updateNotes(binding, [...notes, { ...anchor, draft: '' }]);
      }

      function reviewNote(note, inDialog = false) {
        const editing = note.draft !== undefined;
        const save = () => {
          if (note.draft?.trim()) updateNote(note.id, { text: note.draft.trim(), draft: undefined });
        };
        const cancel = () => updateNote(note.id, note.text ? { draft: undefined } : null);
        const action = (key, icon, onClick) => button(null, {
          icon, className: 'dshcb-ghost', title: t(key), 'aria-label': t(key), onClick,
        });
        return h('section', { className: 'dshcb-note-card', key: note.id },
          h('div', { className: 'dshcb-note-title' },
            h('strong', { title: noteLocation(note, t) }, noteLocation(note, t)),
            note.earlier && h('span', { className: 'dshcb-badge' }, t('earlierRevision')),
            !editing && action('editReviewNote', 'edit', () => beginNote(note)),
            !editing && action('removeReviewNote', 'trash', () => updateNote(note.id, null))),
          inDialog && h('code', { className: 'dshcb-note-code' }, note.code || ' '),
          editing ? h('div', { className: 'dshcb-note-editor' },
            h('textarea', { autoFocus: true, rows: 2, maxLength: 12000, value: note.draft,
              'aria-keyshortcuts': 'Meta+Enter Control+Enter Escape',
              placeholder: t('notePlaceholder'), 'aria-label': t('addReviewNote') + ' ' + note.path + ':' + note.line,
              onChange: e => updateNote(note.id, { draft: e.target.value }),
              onKeyDown: e => {
                if (e.nativeEvent?.isComposing || e.isComposing || e.keyCode === 229) return;
                if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); }
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); save(); }
              },
            }),
            h('div', { className: 'dshcb-note-actions' },
              button(t('cancel'), { className: 'dshcb-ghost', onClick: cancel }),
              button(t('saveReviewNote'), { disabled: !note.draft.trim(), onClick: save }, true, true)))
            : h('p', null, note.text),
          inDialog && !editing && h('div', { className: 'dshcb-note-actions' },
            button(t('noteToDraft'), { icon: 'plus', className: 'dshcb-ghost',
              disabled: !canInsertNotes([note]), onClick: () => insertNotes([note]) })));
      }

      function notesButton() {
        if (!notes.length) return null;
        return button(t('reviewNotes') + ' · ' + notes.length, {
          className: 'dshcb-ghost dshcb-notes-button', icon: 'comment', 'aria-label': t('reviewNotes'),
          'aria-haspopup': 'dialog', onClick: () => setNotesOpen(true),
        });
      }

      function canInsertNotes(list) {
        return list.length > 0 && list.every(note => note.draft === undefined && note.text)
          && reviewPrompt(list, t).length + (draft ? draft.length + 2 : 0) <= 12000;
      }

      function insertNotes(list) {
        if (!canInsertNotes(list) || !sameConversation(binding, live.snapshot?.binding)) return;
        if (!appendDraft(reviewPrompt(list, t))) return;
        const ids = new Set(list.map(note => note.id));
        live.updateNotes(binding, notes.filter(note => !ids.has(note.id)));
        setNotesOpen(false);
        if (root.current?.clientWidth < 1060) { closeChanges(); closeProject(); }
      }

      function notesOverlay() {
        const editing = notes.some(note => note.draft !== undefined);
        const ready = canInsertNotes(notes);
        return h('div', { className: 'dshcb-overlay dshcb-overlay-center dshcb-notes-overlay',
          role: 'dialog', 'aria-modal': true, 'aria-label': t('reviewNotes'),
          onClick: e => { if (e.target === e.currentTarget) setNotesOpen(false); },
        }, h('div', { className: 'dshcb-modal' },
          h('div', { className: 'dshcb-modal-head' },
            h('strong', null, t('reviewNotes') + ' · ' + notes.length),
            button(null, { icon: 'close', autoFocus: !editing, className: 'dshcb-ghost',
              'aria-label': t('close'), onClick: () => setNotesOpen(false) })),
          h('p', { className: 'dshcb-note' }, t('notesHelp')),
          h('div', { className: 'dshcb-note-list' }, notes.map(note => reviewNote(note, true))),
          h('div', { className: 'dshcb-note-actions' },
            !ready && h('span', { role: 'status' }, t(editing ? 'finishNote' : 'noteLong')),
            button(t('notesToDraft'), { icon: 'plus', disabled: !ready, onClick: () => insertNotes(notes) }, true, true))));
      }

      function openChanges() {
        setHeaderMenu(false);
        closeProject();
        setChangesOpen(true);
        void refreshChanges();
      }

      function closeChanges() {
        setChangesOpen(false);
        setReviewForm(null);
      }

      function setReviewForm(reviewForm) {
        setChangesState(current => current.reviewForm === reviewForm ? current : { ...current, reviewForm });
      }

      function chooseReviewTarget(kind) {
        setReviewForm({ kind, value: '' });
        if (kind !== 'branch') return;
        const project = changesAutoKey.current;
        void post('branches', {}).then(({ ok, value }) => {
          if (!ok || !Array.isArray(value?.branches) || changesAutoKey.current !== project) return;
          const branches = value.branches.filter(b => b?.name && !b.current);
          setChangesState(current => current.reviewForm?.kind !== 'branch' ? current : {
            ...current, reviewForm: { ...current.reviewForm, branches },
          });
        });
      }

      async function startReview(form) {
        const project = changesAutoKey.current;
        const target = form.kind === 'work' ? {} : { [form.kind]: form.value.trim() };
        const result = await request('review', {
          ...target, expected: { connectionId, threadId: binding.threadId },
        }, { onError: error => {
          if (changesAutoKey.current === project) setChangesState(current => current.reviewForm
            ? { ...current, reviewForm: { ...current.reviewForm, error } } : current);
        } });
        if (result && changesAutoKey.current === project) {
          closeChanges();
          stickToEnd.current = true;
        }
      }

      async function refreshChanges(reloadDiff = true) {
        const selected = changesState.selected;
        const selectionSeq = diffSeq.current;
        const seq = changesSeq.current + 1;
        changesSeq.current = seq;
        setChangesState(current => ({ ...current, loading: true, failed: false, error: null }));
        const { ok, value } = await post('changes', { op: 'status' });
        if (changesSeq.current !== seq) return;
        if (!ok) {
          setChangesState(current => ({ ...current, loading: false, failed: true, error: value }));
          return;
        }
        const status = value && typeof value.status === 'object' && value.status ? value.status : null;
        setChangesState(current => ({
          ...current,
          loading: false,
          failed: !status,
          status: status ?? current.status,
          error: status ? null : { code: 'changes_failed' },
        }));
        if (!status || !selected || selectionSeq !== diffSeq.current) return;
        const origin = gitOrigin(selected);
        if (!gitEntries(status, origin).some(entry => entry?.path === selected.path)) {
          diffSeq.current++;
          setChangesState(current => ({
            ...current, selected: null, diff: null, diffLoading: false, diffError: null,
          }));
          if (reloadDiff) pushNotice(t('missingFile'));
        } else if (reloadDiff) {
          await selectChange(selected.path, selected.staged, selected.untracked);
        }
      }

      async function selectChange(path, staged, untracked = false) {
        if (typeof path !== 'string' || !path) return;
        const seq = diffSeq.current + 1;
        diffSeq.current = seq;
        setChangesState(current => ({
          ...current,
          selected: { path, staged: staged === true, untracked },
          diff: null,
          diffLoading: true,
          diffError: null,
        }));
        const { ok, value } = await post('changes', {
          op: 'diff', path, staged: staged === true,
          ...(untracked ? { untracked: true, expected: { connectionId, threadId: binding.threadId } } : {}),
        });
        if (diffSeq.current !== seq) return;
        if (!ok) {
          setChangesState(current => ({ ...current, diffLoading: false, diffError: value }));
          return;
        }
        const diff = value && typeof value.diff === 'object' && value.diff ? value.diff : null;
        const file = reviewFileKey(gitOrigin({ staged, untracked }), path);
        setViewed(previous => {
          if (!previous.has(file) || (diff?.patch && previous.get(file) === diffRevision(diff.patch))) return previous;
          const next = new Map(previous);
          next.delete(file);
          return next;
        });
        setChangesState(current => ({ ...current, diffLoading: false, diff }));
      }

      async function changesAction(op, path) {
        if (changesState.actionBusy || streamError || !changesCapable) return;
        const project = changesAutoKey.current;
        changesSeq.current++;
        diffSeq.current++;
        setChangesState(current => ({ ...current, actionBusy: op, error: null }));
        const body = { op };
        if (typeof path === 'string' && path) body.path = path;
        const { ok, value } = await post('changes', body);
        if (changesAutoKey.current !== project) return;
        if (!ok) {
          setChangesState(current => ({ ...current, actionBusy: null, loading: false, diffLoading: false, error: value }));
          return;
        }
        const status = value && typeof value.status === 'object' && value.status ? value.status : null;
        setChangesState(current => ({
          ...current,
          actionBusy: null,
          loading: false,
          diffLoading: false,
          selected: null,
          diff: null,
          diffError: null,
          ...(status ? { status, failed: false } : {}),
        }));
        if (!status) await refreshChanges(false);
      }

      function askRevert(entry) {
        if (!entry?.path) return;
        setConfirm({ kind: 'revert', entry: { path: entry.path, staged: entry.staged === true } });
      }

      function openWorktrees() {
        setHeaderMenu(false);
        setWorktreesOpen(true);
        setWorktreeState(current => ({
          ...current, loading: true, failed: false, error: null, branchesLoading: true,
        }));
        void refreshWorktrees();
        void loadWorktreeBranches();
      }

      function closeWorktrees() {
        setWorktreesOpen(false);
      }

      async function refreshWorktrees() {
        setWorktreeState(current => ({ ...current, loading: true, failed: false, error: null }));
        const { ok, value } = await post('worktrees', { op: 'list' });
        if (!ok) {
          setWorktreeState(current => ({ ...current, loading: false, failed: true, error: value }));
          return;
        }
        const list = Array.isArray(value?.worktrees) ? value.worktrees : [];
        setWorktreeState(current => ({ ...current, loading: false, failed: false, list }));
      }

      async function loadWorktreeBranches() {
        setWorktreeState(current => ({ ...current, branchesLoading: true }));
        const { ok, value } = await post('branches', {});
        setWorktreeState(current => ({
          ...current,
          branchesLoading: false,
          branches: ok && Array.isArray(value?.branches) ? value.branches : [],
        }));
      }

      async function createWorktree() {
        if (worktreeState.creating) return;
        const name = String(worktreeState.name ?? '').trim();
        if (!WORKTREE_NAME.test(name)) return;
        setWorktreeState(current => ({ ...current, creating: true, error: null }));
        const { ok, value } = await post('worktrees', { op: 'create', name });
        setWorktreeState(current => ({ ...current, creating: false, ...(ok ? {} : { error: value }) }));
        if (!ok) return;
        const created = typeof value?.path === 'string' ? value.path : '';
        if (created) {
          setConfirm({
            kind: 'connectWorktree',
            entry: { path: created, branch: typeof value.branch === 'string' ? value.branch : '' },
          });
        }
        await refreshWorktrees();
      }

      function askRemoveWorktree(entry) {
        if (!entry?.path) return;
        setConfirm({ kind: 'removeWorktree', entry: { path: entry.path } });
      }

      async function removeWorktree(path) {
        if (typeof path !== 'string' || !path) return;
        setWorktreeState(current => ({ ...current, removing: path, error: null }));
        const { ok, value } = await post('worktrees', { op: 'remove', path });
        setWorktreeState(current => ({ ...current, removing: null, ...(ok ? {} : { error: value }) }));
        if (ok) await refreshWorktrees();
      }

      async function connectWorktree(entry) {
        const host = binding?.alias;
        const target = typeof entry?.path === 'string' ? entry.path : '';
        if (!host || !target || worktreeState.connecting) return;
        setWorktreeState(current => ({ ...current, connecting: true, error: null }));
        let failure = null;
        const stopped = await request('disconnect', {}, { onError: value => { failure = value; } });
        if (!stopped) {
          setWorktreeState(current => ({
            ...current, connecting: false, error: failure ?? { code: 'operation_failed' },
          }));
          return;
        }
        const value = await connect({ alias: host, workspace: target, native: binding?.native === true });
        if (!value) {
          setWorktreeState(current => ({ ...current, connecting: false }));
          return;
        }
        setWorktreeState(current => ({ ...current, connecting: false, error: null }));
        setWorktreesOpen(false);
        stickToEnd.current = true;
        pushNotice(fill(t('worktreeConnected'), { path: workspaceBasename(target) }));
      }

      function applyForkResult(value) {
        if (value && typeof value === 'object' && value.binding && Array.isArray(value.items)) setSnapshot(value);
        stickToEnd.current = true;
        pushNotice(t('forkNotice'));
      }

      async function forkCurrent() {
        if (!connected || !binding?.threadId || busy || controlBusy || isBusy('fork')) return;
        setHeaderMenu(false);
        const value = await request('fork', { threadId: binding.threadId });
        if (!value) return;
        applyForkResult(value);
      }

      function setInputAnswer(questionId, value) {
        setInputAnswers(current => ({ ...current, [questionId]: value }));
      }

      function inputAnswerFor(question) {
        const selected = inputAnswers[question.id];
        if (question.isOther === true && selected === INPUT_OTHER) {
          return String(inputOther[question.id] ?? '').trim();
        }
        return typeof selected === 'string' ? selected.trim() : '';
      }

      async function submitInputRequest() {
        if (!inputRequest || inputSubmitting) return;
        const answers = {};
        for (const question of inputQuestions) {
          const answer = inputAnswerFor(question);
          if (answer) answers[question.id] = answer;
        }
        setInputSubmitting(true);
        setInputError(null);
        const { ok, value } = await post('answer', { id: inputRequest.id, answers });
        setInputSubmitting(false);
        if (!ok) setInputError(errorText(t, value) || t('inputFailed'));
      }

      async function cancelInputRequest() {
        if (!inputRequest || inputSubmitting) return;
        setInputSubmitting(true);
        setInputError(null);
        const { ok, value } = await post('answer', { id: inputRequest.id, answers: {} });
        setInputSubmitting(false);
        if (!ok) setInputError(errorText(t, value) || t('inputFailed'));
      }

      async function answerMcp(action) {
        if (!inputRequest || inputSubmitting) return;
        setInputSubmitting(true);
        setInputError(null);
        const { ok, value } = await post('answer', { id: inputRequest.id, action });
        setInputSubmitting(false);
        if (!ok) setInputError(errorText(t, value) || t('inputFailed'));
      }

      async function applyPrefs(patch) {
        if (!connected) return;
        setPolicyNotice(null);
        const value = await request('prefs', patch);
        if (!value) return;
        if (typeof value.approvalPolicy === 'string' && value.approvalPolicy) setApproval(value.approvalPolicy);
        if (typeof value.sandbox === 'string' && value.sandbox) setSandbox(value.sandbox);
        const savedText = t('policySaved');
        setPolicyNotice(savedText);
        if (typeof setTimeout === 'function') {
          setTimeout(() => setPolicyNotice(current => (current === savedText ? null : current)), 2500);
        }
      }

      async function applyAutoApprove(next) {
        if (isBusy('prefs')) return;
        const previous = autoApprove;
        // Optimistic: the switch flips immediately and rolls back if the host refuses.
        setAutoApprove(next);
        const value = await request('prefs', { autoApprove: next });
        if (!value) {
          setAutoApprove(previous);
          return;
        }
        if (typeof value.autoApprove === 'boolean') setAutoApprove(value.autoApprove);
        const message = t(next ? 'autoApproveSavedOn' : 'autoApproveSavedOff');
        setPolicyNotice(message);
        if (typeof setTimeout === 'function') {
          setTimeout(() => setPolicyNotice(current => (current === message ? null : current)), 2500);
        }
      }

      async function chooseApprovalMode(next) {
        if (controlBusy || streamError || isBusy('prefs')) return;
        // The approval dropdown carries the auto-approve choice, so one control covers both
        // "which approval policy" and "never ask at all".
        if (next === 'auto') {
          if (!autoApprove) setConfirm({ kind: 'autoApprove' });
          return;
        }
        if (next === 'ask') {
          if (autoApprove) void applyAutoApprove(false);
          return;
        }
        if (!connected || nativeMode || (next === approvalValue && !autoApprove)) return;
        const wasAuto = autoApprove;
        if (wasAuto) setAutoApprove(false);
        const value = await request('prefs', { approvalPolicy: next, ...(wasAuto ? { autoApprove: false } : {}) });
        if (!value) {
          if (wasAuto) setAutoApprove(true);
          return;
        }
        if (typeof value.approvalPolicy === 'string' && value.approvalPolicy) setApproval(value.approvalPolicy);
        if (typeof value.autoApprove === 'boolean') setAutoApprove(value.autoApprove);
        const savedText = t('policySaved');
        setPolicyNotice(savedText);
        if (typeof setTimeout === 'function') {
          setTimeout(() => setPolicyNotice(current => (current === savedText ? null : current)), 2500);
        }
      }

      function chooseSandbox(next) {
        if (!connected || isBusy('prefs') || next === sandboxValue) return;
        if (next === 'danger-full-access') {
          setConfirm({ kind: 'sandbox', value: next });
          return;
        }
        void applyPrefs({ sandbox: next });
      }

      function pushNotice(text, tone) {
        if (!text) return;
        setCommandNotices(list => [...list, {
          id: 'notice-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
          text, tone: tone || 'info',
        }].slice(-6));
      }

      async function executeCommand(id) {
        if (!connected || !id) return;
        setPaletteDismissed(true);
        setPaletteIndex(0);
        if (draft.startsWith('/')) { setDraft(''); persistDraft(''); }
        if (id === 'plan' && planSupported) {
          changeMode(!planning);
          return;
        }
        if (id === 'status') {
          setStatusOpen(true);
          return;
        }
        if (id === 'help') {
          const commands = availableCommands();
          pushNotice(commands.length
            ? t('helpTitle') + ': ' + commands.map(command => '/' + command).join(', ')
            : t('commandNone'));
          return;
        }
        if (id === 'goal') {
          openGoalEditor();
          return;
        }
        if (id === 'compact' || id === 'new' || id === 'review') {
          const value = await request(id, {}, { notice: true });
          if (value && id === 'new') setAttachments([]);
        }
      }

      async function reloadThreads() {
        const term = historySearch.trim();
        const value = await request('threads', {
          limit: 20, includeArchived: true, ...(term ? { search: term } : {}),
        });
        setDrawer(current => current ? { ...current, threads: value?.threads ?? [], loading: false } : current);
      }

      async function openHistory() {
        setDrawer({ threads: [], loading: true });
        await reloadThreads();
      }

      async function resume(threadId) {
        if (!threadId) return;
        const value = await request('resume', { threadId });
        if (value) {
          setDrawer(null);
          stickToEnd.current = true;
        }
      }

      function openThreadMenu(entry) {
        if (!entry?.id) return;
        setThreadMenu({ id: entry.id, mode: 'menu', thread: entry });
      }

      function beginRename(entry) {
        if (!entry?.id) return;
        setThreadMenu({ id: entry.id, mode: 'rename', thread: entry, value: entry.name || entry.preview || '' });
      }

      async function submitRename() {
        const menu = threadMenu;
        if (!menu?.id) return;
        const name = String(menu.value ?? '').trim();
        if (!name) return;
        const value = await request('rename', { threadId: menu.id, name });
        if (!value) return;
        setThreadMenu(null);
        await reloadThreads();
      }

      async function forkThread(entry) {
        if (!entry?.id) return;
        const value = await request('fork', { threadId: entry.id });
        if (!value) return;
        setThreadMenu(null);
        setDrawer(null);
        applyForkResult(value);
      }

      async function toggleArchive(entry) {
        if (!entry?.id) return;
        const value = await request(entry.archived ? 'unarchive' : 'archive', { threadId: entry.id });
        if (!value) return;
        setThreadMenu(null);
        await reloadThreads();
      }

      function askDelete(entry) {
        if (!entry?.id) return;
        setThreadMenu(null);
        setConfirm({ kind: 'delete', thread: entry });
      }

      async function confirmAction() {
        const current = confirm;
        if (!current) return;
        setConfirm(null);
        if (current.kind === 'sandbox') {
          await applyPrefs({ sandbox: current.value });
          return;
        }
        if (current.kind === 'autoApprove') {
          await applyAutoApprove(true);
          return;
        }
        if (current.kind === 'delete' && current.thread?.id) {
          const value = await request('delete', { threadId: current.thread.id });
          if (value) await reloadThreads();
          return;
        }
        if (current.kind === 'revert' && current.entry?.path) {
          await changesAction('revert', current.entry.path);
          return;
        }
        if (current.kind === 'removeWorktree' && current.entry?.path) {
          await removeWorktree(current.entry.path);
          return;
        }
        if (current.kind === 'connectWorktree' && current.entry?.path) {
          await connectWorktree(current.entry);
          return;
        }
        if (current.kind === 'forgetWorkspace' && current.entry) {
          const entry = current.entry;
          const isCurrent = workspaceEntryIsCurrent(entry);
          setWorkspaceBusy('forget');
          try {
            if (isCurrent && connected && !(await disconnectForWorkspace())) return;
            const value = await request('forget', { alias: entry.alias, workspace: entry.workspace });
            if (value) {
              pushNotice(fill(t('workspaceRemoved'), { workspace: workspaceBasename(entry.workspace) }));
            } else {
              setWorkspaceError(t('switchWorkspaceFailed'));
            }
          } finally {
            setWorkspaceBusy(null);
          }
        }
      }

      async function loadMcp() {
        if (!connected || inFlight.current.has('mcp')) return;
        setMcpState(current => ({
          servers: current?.servers ?? (Array.isArray(snapshot?.mcp) ? snapshot.mcp : null),
          loading: true, failed: false,
        }));
        const value = await request('mcp');
        setMcpState(current => ({
          servers: value?.servers ?? current?.servers ?? [],
          loading: false, failed: !value,
        }));
      }

      async function chooseModel(modelId) {
        if (!connected || isBusy('model')) return;
        const model = models.find(entry => entry.id === modelId);
        const effort = model?.defaultEffort || model?.efforts?.[0]?.id;
        await request('model', { model: modelId, ...(effort ? { effort } : {}) });
      }

      async function chooseEffort(effort) {
        if (!connected || !binding?.model || isBusy('model')) return;
        await request('model', { model: binding.model, effort });
      }

      function workspaceEntryIsCurrent(entry) {
        return Boolean(binding && entry
          && entry.alias === binding.alias && entry.workspace === binding.workspace);
      }

      function closeBrowse() {
        // Invalidate any in-flight directory request so a late response cannot revive
        // the popup or overwrite a newer navigation.
        browseSeq.current += 1;
        setBrowse(null);
      }

      function closeWorkspaceManager() {
        setWorkspaceOpen(false);
        closeBrowse();
        setWorkspaceError(null);
        setWorkspaceBusy(null);
      }

      async function disconnectForWorkspace() {
        let failure = null;
        const stopped = await request('disconnect', {}, {
          onError: value => { failure = value; },
        });
        if (!stopped) {
          setWorkspaceError(errorText(t, failure ?? { code: 'operation_failed' }));
        }
        return stopped;
      }

      function openWorkspaceManager() {
        setConfirm(null);
        setWorkspaceError(null);
        setWorkspaceBusy(null);
        setWorkspaceOpen(true);
        setAddAlias(binding?.alias || saved[0]?.alias || alias || '');
        setAddPath(binding?.workspace || workspace || '');
      }

      function beginWorkspaceSwitch() {
        if (busy || connecting || reconnecting || controlBusy) {
          setWorkspaceError(t('switchBusy'));
          return;
        }
        setWorkspaceError(null);
        void openDirectoryBrowser();
      }

      async function switchWorkspace(entry) {
        if (!entry || workspaceBusy) return;
        if (busy) {
          setWorkspaceError(t('switchBusy'));
          return;
        }
        setWorkspaceError(null);
        setWorkspaceBusy('switch');
        try {
          if (connected && !(await disconnectForWorkspace())) return;
          const value = await connect({
            alias: entry.alias, workspace: entry.workspace, native: entry.native === true,
            ...(typeof entry.approvalPolicy === 'string' && entry.approvalPolicy
              ? { approvalPolicy: entry.approvalPolicy } : {}),
            ...(typeof entry.sandbox === 'string' && entry.sandbox
              ? { sandbox: entry.sandbox } : {}),
          });
          if (!value) {
            setWorkspaceError(t('switchWorkspaceFailed'));
            return;
          }
          // A saved connection remembers its model/effort pair; restore it after the
          // workspace opens without blocking the switch if the model list changed.
          if (typeof entry.model === 'string' && entry.model) {
            let failure = null;
            const applied = await request('model', {
              model: entry.model,
              ...(typeof entry.effort === 'string' && entry.effort ? { effort: entry.effort } : {}),
            }, { onError: errorValue => { failure = errorValue; } });
            if (!applied) pushNotice(errorText(t, failure ?? { code: 'operation_failed' }), 'error');
          }
          setWorkspaceOpen(false);
          pushNotice(fill(t('workspaceSwitched'), { workspace: workspaceBasename(entry.workspace) }));
        } finally {
          setWorkspaceBusy(null);
        }
      }

      async function disconnectWorkspace() {
        if (workspaceBusy) return;
        setWorkspaceError(null);
        setWorkspaceBusy('disconnect');
        try {
          const value = await request('disconnect');
          if (!value) {
            setWorkspaceError(t('switchWorkspaceFailed'));
            return;
          }
          setWorkspaceOpen(false);
          pushNotice(t('workspaceDisconnected'));
        } finally {
          setWorkspaceBusy(null);
        }
      }

      async function addWorkspaceEntry(event) {
        event?.preventDefault?.();
        if (workspaceBusy || busy) {
          setWorkspaceError(t('switchBusy'));
          return;
        }
        const host = addAlias.trim();
        const root = addPath.trim();
        if (!host) {
          setWorkspaceError(t('aliasRequired'));
          return;
        }
        if (!root || !isAbsoluteWorkspacePath(root)) {
          setWorkspaceError(t('invalidWorkspacePath'));
          return;
        }
        setWorkspaceError(null);
        setWorkspaceBusy('add');
        try {
          // The host refuses a second connect while a connection is live; switching to
          // the newly added workspace therefore disconnects first, exactly like saved
          // workspace switching. A failed disconnect aborts the add with the host error.
          if (connected && !(await disconnectForWorkspace())) return;
          const value = await connect({ alias: host, workspace: root, native: true, fresh: true });
          if (!value) {
            setWorkspaceError(t('switchWorkspaceFailed'));
            return;
          }
          setWorkspaceOpen(false);
          setAddPath('');
          pushNotice(fill(t('workspaceAdded'), { workspace: workspaceBasename(root) }));
        } finally {
          setWorkspaceBusy(null);
        }
      }

      function askRemoveWorkspace(entry) {
        if (!entry || workspaceBusy) return;
        setConfirm({ kind: 'forgetWorkspace', entry });
      }

      async function openDirectoryBrowser() {
        browseSeq.current += 1;
        setBrowse({ loading: true, path: '', parent: null, entries: [], error: null });
        const start = isAbsoluteWorkspacePath(addPath) ? addPath.trim() : '';
        await loadDirectories(start);
      }

      async function loadDirectories(target) {
        browseSeq.current += 1;
        const seq = browseSeq.current;
        setBrowse(current => current ? {
          loading: true,
          path: current.path || target || '',
          parent: current.parent ?? null,
          entries: current.entries ?? [],
          error: null,
        } : current);
        const { ok, value } = await post('directories', target ? { path: target } : {});
        // A closed/reopened browser or a newer navigation means this response is stale.
        if (seq !== browseSeq.current) return;
        if (!ok) {
          setBrowse(current => ({
            loading: false,
            path: current?.path || target || '',
            parent: current?.parent ?? null,
            entries: [],
            error: errorText(t, value),
          }));
          return;
        }
        setBrowse({
          loading: false,
          path: typeof value?.path === 'string' ? value.path : (target || ''),
          parent: typeof value?.parent === 'string' && value.parent ? value.parent : null,
          entries: Array.isArray(value?.entries)
            ? value.entries.filter(entry => entry && typeof entry.path === 'string') : [],
          error: null,
        });
      }

      function chooseBrowseDirectory() {
        if (!browse || browse.loading || browse.error || !browse.path) return;
        setAddPath(browse.path);
        setWorkspaceError(null);
        closeBrowse();
      }

      function savedList() {
        if (!saved.length) return null;
        return h('div', { className: 'dshcb-saved' },
          h('div', { className: 'dshcb-saved-head' },
            h('span', null, t('savedConnections')),
            button(t('workspaces'), {
              className: 'dshcb-ghost dshcb-saved-manage', icon: 'folder',
              onClick: () => openWorkspaceManager(),
            })),
          saved.map(entry => {
            const policySummary = [entry.approvalPolicy, entry.sandbox].some(Boolean)
              ? [entry.approvalPolicy ? labelFor(t, policyLabels, entry.approvalPolicy) : null,
                entry.sandbox ? labelFor(t, sandboxLabels, entry.sandbox) : null].filter(Boolean).join(' \u00b7 ')
              : '';
            return h('div', {
              key: entry.alias + '\u0000' + entry.workspace, className: 'dshcb-saved-row',
            },
            h('button', {
              type: 'button', className: 'dshcb-saved-main', disabled: controlBusy || connecting,
              onClick: () => {
                setAlias(entry.alias);
                setWorkspace(entry.workspace);
                setNative(entry.native === true);
              },
            },
            h('strong', null, entry.alias),
            h('span', { className: 'dshcb-tool-path' }, entry.workspace),
            policySummary && h('span', { className: 'dshcb-saved-summary' }, policySummary),
            entry.native && h('span', { className: 'dshcb-badge dshcb-badge-accent', style: { marginTop: '2px' } }, t('nativeActive'))),
            button(null, {
              className: 'dshcb-ghost dshcb-saved-probe', icon: 'signal', title: t('probe'),
              'aria-label': t('probe') + ': ' + entry.alias,
              disabled: controlBusy || connecting || isBusy('probe'),
              onClick: () => {
                setAlias(entry.alias);
                void probeAlias(entry.alias);
              },
            }),
            button(t('connect'), { disabled: controlBusy || connecting, onClick: () => void connect(entry) }),
            button('\u00d7', {
              className: 'dshcb-ghost',
              title: t('forgetConnection'),
              'aria-label': t('forgetConnection'),
              disabled: controlBusy || connecting,
              onClick: () => void request('forget', { alias: entry.alias, workspace: entry.workspace }),
            }));
          }));
      }

      function probeLine() {
        if (!probe) return null;
        if (probe.loading) {
          return h('div', { className: 'dshcb-probe', role: 'status' },
            h('span', { className: 'dshcb-dots', 'aria-hidden': true }, h('i'), h('i'), h('i')),
            h('span', null, t('probing') + (probe.alias ? ' ' + probe.alias : '')));
        }
        const sshFailed = probe.ok && probe.ssh && probe.ssh.ok === false;
        return h('div', { className: 'dshcb-probe', 'data-ok': probe.ok ? 'true' : 'false', role: 'status' },
          h('span', { className: 'dshcb-probe-icon', 'aria-hidden': true }, probe.ok ? '\u2713' : '\u2717'),
          h('span', null, probe.ok
            ? t('probeVersion') + ' ' + displayVersion(probe.version) + ' \u00b7 '
              + t(probe.loggedIn ? 'probeLoggedIn' : 'probeLoggedOut') + (sshFailed ? ' \u00b7 ' + t('probeSshFailed') : '')
            : t('probeFailed') + (probe.message ? ': ' + probe.message : '')),
          sshFailed && probe.ssh.detail ? h('span', { className: 'dshcb-probe-hint' }, probe.ssh.detail) : null,
          !probe.ok && probe.hint ? h('span', { className: 'dshcb-probe-hint' }, probe.hint) : null);
      }

      function reconnectBanner() {
        return h('div', {
          className: 'dshcb-reconnect', 'data-failed': reconnectFailed ? 'true' : 'false', role: 'status',
        },
        h('div', { className: 'dshcb-reconnect-text' },
          h('strong', null, reconnectFailed ? t('reconnectFailed') : t('reconnectLost')),
          !reconnectFailed && reconnectState && h('span', null, fill(t('reconnectDetail'), {
            attempt: reconnectAttempt, max: reconnectMax || '\u2014', seconds: reconnectSeconds,
          })),
          reconnectFailed && h('p', { className: 'dshcb-reconnect-failed-body' }, t('reconnectFailedBody')),
          reconnectFailed && (errorHint || errorDetail)
            ? h('p', { className: 'dshcb-reconnect-failed-body' }, errorHint || errorDetail) : null),
        h('div', { className: 'dshcb-actions' },
          button(t('retryNow'), {
            icon: 'refresh', disabled: isBusy('connect'),
            onClick: () => void retryReconnect(),
          }),
          !reconnectFailed && button(t('stopReconnect'), {
            className: 'dshcb-ghost', disabled: isBusy('disconnect'),
            onClick: () => void request('disconnect'),
          })));
      }

      function setupCard() {
        return h('form', {
          className: 'dshcb-card',
          onSubmit: event => {
            event.preventDefault();
            if (!controlBusy && !streamError && !connecting) void connect();
          },
        },
        h('h2', null, t('setup')),
        h('p', null, t('setupHelp')),
        savedList(),
        probeLine(),
        h('label', { className: 'dshcb-label' }, t('cloud'), h('input', {
          className: 'dshcb-input', value: alias, required: true, autoComplete: 'off', spellCheck: false,
          placeholder: 'codex-vps', maxLength: 128, onChange: e => setAlias(e.target.value),
        })),
        h('label', { className: 'dshcb-label' }, t('workspace'), h('input', {
          className: 'dshcb-input', value: workspace, required: true, autoComplete: 'off', spellCheck: false,
          placeholder: '/path/to/project', maxLength: 2048, onChange: e => setWorkspace(e.target.value),
        })),
        h('label', { className: 'dshcb-label dshcb-check' },
          h('input', {
            type: 'checkbox', checked: native, disabled: connecting, onChange: e => setNative(e.target.checked),
          }),
          t('nativeMode')),
        h('label', { className: 'dshcb-label' }, t('approvalPolicy'),
          h('div', { className: 'dshcb-select-wrap' }, approvalModeSelect())),
        policyNotice && h('div', { className: 'dshcb-auto-approve-row' },
          h('span', { className: 'dshcb-toast', role: 'status' }, policyNotice)),
        h('div', { className: 'dshcb-actions' },
          button(t(connecting ? 'connecting' : 'connect'), {
            type: 'submit',
            disabled: controlBusy || streamError || connecting || !alias.trim() || !workspace.trim(),
          }, true, true),
          button(t(probe?.loading ? 'probing' : 'probe'), {
            icon: 'signal',
            disabled: controlBusy || streamError || connecting || isBusy('probe') || !alias.trim(),
            onClick: () => void probeAlias(alias),
          }),
          button(t('workspaces'), { icon: 'folder', onClick: () => openWorkspaceManager() }),
          binding && button(t('newThread'), {
            disabled: controlBusy || streamError || connecting || !alias.trim() || !workspace.trim(),
            onClick: () => void connect({ fresh: true }),
          })));
      }

      function goalEditor() {
        const current = goal && typeof goal === 'object' ? goal : null;
        const statusKey = typeof current?.status === 'string' && goalStatusKeys[current.status]
          ? goalStatusKeys[current.status] : null;
        const statusText = statusKey ? t(statusKey) : (current?.status || '\u2014');
        const tokens = current && Number.isFinite(current.tokensUsed)
          ? (Number.isFinite(current.tokenBudget)
            ? formatCount(current.tokensUsed) + ' / ' + formatCount(current.tokenBudget)
            : formatCount(current.tokensUsed))
          : '\u2014';
        const time = current && Number.isFinite(current.timeUsedSeconds)
          ? formatDuration(current.timeUsedSeconds) : null;
        return h('div', {
          className: 'dshcb-goal-popover dshcb-goal-editor', role: 'dialog', 'aria-label': t('goalTitle'),
          onClick: event => event.stopPropagation(),
        },
        h('div', { className: 'dshcb-setting-row' },
          h('div', { className: 'dshcb-setting-text' },
            h('span', { className: 'dshcb-setting-label' }, t('goalEdit')),
            !current && h('span', { className: 'dshcb-setting-help' }, t('goalNone'))),
          button(null, {
            className: 'dshcb-ghost', icon: 'refresh', title: t('goalRefresh'),
            'aria-label': t('goalRefresh'), disabled: goalBusy,
            onClick: () => void refreshGoal(),
          })),
        h('div', { className: 'dshcb-goal-meta' },
          h('span', null, h('strong', null, t('goalStatus') + ': '), statusText),
          h('span', null, h('strong', null, t('goalTokens') + ': '), tokens),
          time && h('span', null, h('strong', null, t('goalTime') + ': '), time)),
        h('label', { className: 'dshcb-field' }, t('goalObjective'),
          h('textarea', {
            className: 'dshcb-input', value: goalObjective, rows: 3, maxLength: 4000,
            'aria-label': t('goalObjective'),
            onChange: event => setGoalObjective(event.target.value),
          })),
        h('label', { className: 'dshcb-field' }, t('goalStatus'),
          h('select', {
            className: 'dshcb-select', value: goalStatusValue, 'aria-label': t('goalStatus'),
            onChange: event => setGoalStatusValue(event.target.value),
          },
          h('option', { value: 'active' }, t('goalStatusActive')),
          h('option', { value: 'paused' }, t('goalStatusPaused')),
          h('option', { value: 'blocked' }, t('goalStatusBlocked')),
          h('option', { value: 'usageLimited' }, t('goalStatusUsageLimited')),
          h('option', { value: 'budgetLimited' }, t('goalStatusBudgetLimited')),
          h('option', { value: 'complete' }, t('goalStatusComplete')))),
        h('label', { className: 'dshcb-field' }, t('goalBudget'),
          h('input', {
            className: 'dshcb-input', type: 'number', min: 1, value: goalBudget,
            placeholder: t('goalBudgetPlaceholder'), 'aria-label': t('goalBudget'),
            onChange: event => setGoalBudget(event.target.value),
          })),
        goalError && h('div', { className: 'dshcb-setting-help', 'data-tone': 'error', role: 'alert' }, goalError),
        h('div', { className: 'dshcb-actions' },
          button(t('goalSave'), {
            disabled: goalBusy || !goalObjective.trim(),
            onClick: () => void saveGoal(),
          }, true, true),
          current && button(t('goalClear'), {
            className: 'dshcb-ghost', icon: 'trash',
            disabled: goalBusy || isBusy('goal'),
            onClick: () => void clearGoal(),
          }),
          button(t('close'), { className: 'dshcb-ghost', onClick: () => closeGoalEditor() })));
      }

      function workspaceChip() {
        return h('button', {
          type: 'button', className: 'dshcb-workspace-chip',
          title: binding
            ? [binding.workspace, binding.alias].filter(Boolean).join(' \u00b7 ')
            : t('workspaces'),
          'aria-label': t('workspaces'),
          onClick: () => { setMobileNav(false); openWorkspaceManager(); },
        },
        glyph('folder', 12),
        h('span', { className: 'dshcb-workspace-chip-name' },
          binding?.workspace ? workspaceBasename(binding.workspace) : t('workspaces')),
        h('span', { className: 'dshcb-workspace-chip-caret', 'aria-hidden': true }, glyph('chevron', 10)));
      }

      function newChat() {
        if (blocked) return;
        setMobileNav(false);
        setQuick(null);
        void request('new').then(value => {
          if (value) { setAttachments([]); focusComposer(); }
        });
      }

      function chatTitle(entry) {
        return entry.title || entry.name || entry.preview || t('newChat');
      }

      function sidebar() {
        const row = entry => {
          const active = entry.id === binding?.threadId;
          const pinned = isPinned(entry.id);
          const title = chatTitle(entry);
          const pending = followUps.pending(binding, entry.id);
          return h('div', { className: 'dshcb-nav-row', key: entry.id, 'data-current': active },
            h('button', {
              type: 'button', className: 'dshcb-nav-chat', title, 'aria-current': active ? 'page' : undefined,
              disabled: blocked && !active,
              onClick: () => { setMobileNav(false); if (!active) void resume(entry.id); else goLatest(); },
            }, h('span', null, title), active && busy && h('i', { className: 'dshcb-shimmer-dot' }),
            pending > 0 && h('span', { className: 'dshcb-paused-count', title: t('pausedQueue'),
              'aria-label': t('pausedQueue') + ' ' + pending }, String(pending))),
            button(null, {
              icon: 'pin', className: 'dshcb-ghost dshcb-pin', 'aria-pressed': pinned,
              title: t(pinned ? 'unpinChat' : 'pinChat'), 'aria-label': t(pinned ? 'unpinChat' : 'pinChat'),
              onClick: () => togglePin(entry.id),
            }));
        };
        const fixed = recent.filter(entry => isPinned(entry.id));
        return h('aside', { className: 'dshcb-nav', 'aria-label': t('history') },
          h('div', { className: 'dshcb-nav-top' },
            button(t('newChat'), { icon: 'edit', className: 'dshcb-ghost', disabled: blocked, onClick: newChat }),
            button(null, { className: 'dshcb-ghost', icon: 'sidebar', title: t('navigation'),
              'aria-label': t('navigation'), onClick: toggleNav })),
          button(t('quickOpen'), { icon: 'search', className: 'dshcb-ghost dshcb-nav-search', onClick: showQuick }),
          h('div', { className: 'dshcb-nav-body' },
            fixed.length > 0 && h('h3', null, t('pinnedChats')),
            fixed.map(row),
            h('h3', null, t('projects')),
            workspaceChip(),
            recent.filter(entry => !isPinned(entry.id)).slice(0, 16).map(row),
            button(t('history'), { className: 'dshcb-ghost dshcb-all', icon: 'clock',
              disabled: controlBusy, onClick: () => { setMobileNav(false); void openHistory(); } }),
            saved.filter(entry => !workspaceEntryIsCurrent(entry)).map(entry => button(workspaceBasename(entry.workspace), {
              className: 'dshcb-ghost dshcb-project', icon: 'folder', disabled: blocked,
              key: JSON.stringify([entry.alias, entry.workspace]), title: entry.alias + ' · ' + entry.workspace,
              onClick: () => { setMobileNav(false); void switchWorkspace(entry); },
            }))),
          button(t('workspaces'), { className: 'dshcb-ghost dshcb-project', icon: 'plus',
            onClick: () => { setMobileNav(false); openWorkspaceManager(); } }));
      }

      function commandMenu() {
        const term = quick.trim().toLowerCase();
        const shortcuts = quickMode === 'shortcuts';
        const label = t(shortcuts ? 'keyboardShortcuts' : fileSearch ? 'projectFiles' : 'quickOpen');
        const loading = fileSearch && fileResults?.query !== quick;
        const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
        const mod = mac ? '⌘' : 'Ctrl+';
        const alt = mac ? '⌥' : 'Alt+';
        const commands = [
          { title: t('newChat'), icon: 'edit', run: newChat, disabled: blocked, shortcut: mod + 'N' },
          { title: t('projectFiles'), icon: 'file', run: () => showQuick('files'), shortcut: mod + 'P' },
          files && { title: t('fileTree'), icon: 'folder', run: () => openProject(null),
            shortcut: mod + (mac ? '⇧' : 'Shift+') + 'E' },
          { title: t('findChat'), icon: 'search', shortcut: mod + 'F', run: () => { setMatchIndex(0); setFindText(''); } },
          { title: t('navigation'), icon: 'sidebar', run: toggleNav, shortcut: mod + 'B' },
          { title: t('progressReview'), icon: 'shield', run: jumpToApproval, disabled: !pendingApproval, shortcut: mod + alt + 'A' },
          { title: t('keyboardShortcuts'), icon: 'list', run: () => showQuick('shortcuts'), shortcut: mod + '/' },
          { title: t('history'), icon: 'clock', run: openHistory, disabled: controlBusy },
          { title: t('workspaces'), icon: 'folder', run: openWorkspaceManager },
          changesCapable && { title: t('trackChanges'), icon: 'git', run: openChanges, disabled: streamError, shortcut: 'Ctrl+Shift+G' },
          planSupported && { title: t('planMode'), icon: 'list', run: () => changeMode(!planning) },
          { title: t('goalTitle'), icon: 'spark', run: openGoalEditor, disabled: blocked },
          { title: t('worktreesTitle'), icon: 'branch', run: openWorktrees, disabled: blocked },
          { title: t('refresh'), icon: 'refresh', run: () => request('refresh'), disabled: controlBusy || streamError },
          { title: t('settings'), icon: 'settings', run: openSettings, shortcut: mod + ',' },
        ];
        const keys = !shortcuts ? [] : [
          { title: t('quickOpen'), shortcut: mod + 'K' },
          ...commands.filter(command => command?.shortcut),
          ...(files ? [{ title: t('goToLine'), shortcut: mod + 'L' }] : []),
          { title: t('pinToggle'), shortcut: mod + alt + 'P' },
          { title: t('openRecent'), shortcut: mod + alt + '1–6' },
          { title: t('modelMenu'), shortcut: 'Ctrl+Shift+M' },
          { title: t('newerMatch'), shortcut: mod + 'G' },
          { title: t('olderMatch'), shortcut: mod + (mac ? '⇧' : 'Shift+') + 'G' },
          { title: t('previousPrompt'), shortcut: '↑' },
          { title: t('send'), shortcut: clientSettings.sendShortcut === 'cmdEnter' ? mod + 'Enter' : 'Enter' },
          { title: t('lineBreak'), shortcut: 'Shift+Enter' },
          { title: t('allow') + ' · ' + t('focusedApproval'), shortcut: 'Enter' },
          { title: t('deny') + ' · ' + t('focusedApproval'), shortcut: 'Esc' },
        ].filter(({ title, shortcut }) => {
          const name = shortcut.replace('⌘', 'Cmd+').replace('⌥', 'Alt+').replace('⇧', 'Shift+');
          return (title + ' ' + shortcut + ' ' + name).toLowerCase().includes(term);
        });
        const actions = shortcuts ? [] : fileSearch ? (loading ? [] : fileResults?.files ?? []).map(entry => {
          const { line, end } = fileResults;
          const suffix = entry.kind === 'file' && line ? ':' + line + (end && end !== line ? '-' + end : '') : '';
          return {
            title: entry.path + suffix, icon: entry.kind === 'dir' ? 'folder' : 'file',
            preview: files && entry.kind === 'file' ? () => openProject({ path: entry.path, line, end }) : null,
            run: () => insertProjectText(mentionInsertToken({ kind: entry.kind, entry }) + suffix + ' '),
          };
        }) : [
          ...commands,
          ...recent.map(entry => ({ title: chatTitle(entry), icon: isPinned(entry.id) ? 'pin' : 'clock',
            run: () => entry.id === binding?.threadId ? goLatest() : resume(entry.id), disabled: blocked })),
        ].filter(action => action && !action.disabled && action.title.toLowerCase().includes(term));
        const selected = Math.min(quickIndex, actions.length - 1);
        const run = action => { if (action) { setQuick(null); void action.run(); } };
        return h('div', { className: 'dshcb-overlay dshcb-quick', role: 'dialog', 'aria-label': label,
          onClick: e => { if (e.target === e.currentTarget) setQuick(null); } },
        h('div', { className: 'dshcb-quick-box' },
          h('div', { className: 'dshcb-quick-field' }, glyph('search', 18),
            h('input', { key: quickMode, value: quick, autoFocus: true, maxLength: 160,
              placeholder: shortcuts ? t('shortcutSearch') : label, 'aria-label': label,
              onChange: e => { setQuick(e.target.value); setQuickIndex(0); },
              onKeyDown: e => {
                if (e.nativeEvent?.isComposing || e.keyCode === 229 || !actions.length) return;
                if (e.key === 'Enter') {
                  e.preventDefault();
                  const action = actions[selected];
                  if (e.altKey && action.preview) action.preview();
                  else run(action);
                }
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  setQuickIndex((selected + actions.length + (e.key === 'ArrowDown' ? 1 : -1)) % actions.length);
                }
              },
            }), button(null, { icon: 'close', className: 'dshcb-ghost', 'aria-label': t('close'), onClick: () => setQuick(null) })),
          h('div', { className: 'dshcb-quick-results' },
            shortcuts && keys.length > 0 && h('dl', { className: 'dshcb-keys' },
              keys.map(entry => h('div', { key: entry.title }, h('dt', null, entry.title),
                h('dd', null, h('kbd', null, entry.shortcut))))),
            !keys.length && !actions.length && h('p', { className: 'dshcb-note' },
              t(loading ? 'loading' : fileSearch && !fileResults?.files ? 'fileSearchFailed' : 'nothingFound')),
            fileSearch && actions.length > 0 && h('p', { className: 'dshcb-note' }, t(files ? 'fileSearchPreview' : 'fileSearchHelp')),
            actions.map((action, i) => {
              const item = button(action.title, {
                key: i, icon: action.icon, className: 'dshcb-ghost', 'data-current': selected === i,
                children: action.shortcut && h('kbd', null, action.shortcut),
                ref: node => { if (node && i === selected) node.scrollIntoView({ block: 'nearest' }); },
                onClick: () => run(action),
              });
              return action.preview ? h('div', { key: i, className: 'dshcb-file-result' }, item,
                button(null, { icon: 'file', className: 'dshcb-ghost', title: t('openFile'),
                  'aria-label': t('openFile') + ' ' + action.title, onClick: action.preview })) : item;
            }))));
      }

      function findBar() {
        return h('div', { className: 'dshcb-find' }, glyph('search', 15),
          h('input', { value: findText, autoFocus: true, placeholder: t('findChat'), 'aria-label': t('findChat'),
            onChange: e => { setFindText(e.target.value); setMatchIndex(0); },
            onKeyDown: e => {
              if (e.key === 'Enter' && !e.nativeEvent?.isComposing) { e.preventDefault(); stepMatch(e.shiftKey ? -1 : 1); }
            } }),
          h('span', { role: 'status' }, needle ? (matches.length ? (activeMatch + 1) + ' / ' + matches.length : t('nothingFound')) : ''),
          ...[-1, 1].map(delta => button(null, { key: delta, icon: delta === 1 ? 'down' : 'arrowUp',
            className: 'dshcb-ghost', 'aria-label': t(delta === 1 ? 'newerMatch' : 'olderMatch'),
            disabled: !matches.length, onClick: () => stepMatch(delta) })),
          button(null, { className: 'dshcb-ghost', icon: 'close', 'aria-label': t('close'),
            onClick: () => { setFindText(null); focusComposer(); } }));
      }

      function header() {
        return h('header', { className: 'dshcb-head' },
          h('div', { className: 'dshcb-brand' },
            connected ? button(null, {
              className: 'dshcb-ghost dshcb-toggle-nav', icon: 'sidebar', title: t('navigation'),
              'aria-label': t('navigation'), onClick: toggleNav,
            }) : h('div', { className: 'dshcb-logo' }, h(BrandMark, { size: 20 })),
            h('div', { className: 'dshcb-identity' },
              h('div', { className: 'dshcb-title-row' },
                h('h1', { title: connected ? currentTitle : t('panel') }, connected ? currentTitle : t('panel')),
                (goalActive || goalOpen) && h('div', { className: 'dshcb-goal-wrap' },
                  goalActive && h('button', {
                    type: 'button', className: 'dshcb-goal-chip',
                    title: [t('goalTitle'), goal.objective].filter(Boolean).join(': '),
                    'aria-label': t('goalTitle'),
                    'aria-haspopup': 'dialog', 'aria-expanded': goalOpen ? 'true' : 'false',
                    onClick: () => (goalOpen ? closeGoalEditor() : openGoalEditor()),
                  },
                  glyph('spark', 11),
                  h('span', { className: 'dshcb-goal-chip-text' },
                    typeof goal.objective === 'string' && goal.objective ? goal.objective : t('goalChip'))),
                  goalOpen && goalEditor())),
              !connected && workspaceChip())),
          h('div', { className: 'dshcb-meta' },
            connected && button(null, { className: 'dshcb-ghost', icon: 'search',
              title: t('quickOpen'), 'aria-label': t('quickOpen'), onClick: showQuick }),
            connected && button(null, { className: 'dshcb-ghost dshcb-new-inline', icon: 'edit', disabled: blocked,
              title: t('newChat'), 'aria-label': t('newChat'), onClick: newChat }),
            files && button(null, { className: 'dshcb-ghost dshcb-tree-btn', icon: 'folder',
              title: t('fileTree'), 'aria-label': t('fileTree'), 'aria-expanded': Boolean(project),
              onClick: () => project ? closeProject() : openProject(null) }),
            changesCapable && h('button', {
              type: 'button', className: 'dshcb-btn dshcb-ghost dshcb-changes-btn',
              title: t('changesTitle'), 'aria-label': t('changesTitle'),
              'aria-haspopup': 'dialog',
              disabled: controlBusy || streamError,
              onClick: () => openChanges(),
            },
            glyph('git', 12),
            h('span', { className: 'dshcb-changes-chip' },
              h('strong', null, changesStatus?.branch || t('changesTitle')),
              (changeCount > 0 || (snapshot?.diff && typeof snapshot.diff === 'object'))
                && h('span', { className: 'dshcb-changes-count' }, changeCount > 0 ? String(changeCount) : '\u2022'))),
            h('div', { className: 'dshcb-header-menu-wrap', ref: headerMenuRef },
              h('button', {
                type: 'button', className: 'dshcb-btn dshcb-ghost',
                title: t('panelMenu'), 'aria-label': t('panelMenu'),
                'aria-haspopup': 'menu', 'aria-expanded': headerMenu ? 'true' : 'false',
                disabled: Boolean(busy) || controlBusy || reconnecting,
                onClick: () => setHeaderMenu(open => !open),
              }, glyph('more', 14)),
              headerMenu && h('div', { className: 'dshcb-header-menu', role: 'menu' },
                button(t('workspaces'), {
                  className: 'dshcb-menu-item', icon: 'folder',
                  disabled: controlBusy || streamError,
                  onClick: () => { setHeaderMenu(false); openWorkspaceManager(); },
                }),
                button(t('forkThread'), {
                  className: 'dshcb-menu-item', icon: 'fork',
                  disabled: !connected || !binding?.threadId || busy || controlBusy || isBusy('fork'),
                  onClick: () => void forkCurrent(),
                }),
                button(t('worktreesTitle'), {
                  className: 'dshcb-menu-item', icon: 'branch',
                  disabled: !connected || !binding || busy || controlBusy,
                  onClick: () => openWorktrees(),
                }))),
            button(null, {
              className: 'dshcb-btn dshcb-ghost dshcb-settings-btn', icon: 'settings',
              title: t('settings'), 'aria-label': t('settings'), ref: settingsButton,
              onClick: () => openSettings(),
            }),
            h('span', { className: 'dshcb-state', 'data-connected': connected && !streamError,
              title: [statusText(), binding?.alias, binding?.native && t('nativeActive'), account?.planType].filter(Boolean).join(' · '),
              'data-connecting': connecting || reconnecting, role: 'status' },
              statusText()),
            (connected || connecting || reconnecting) && button(t('disconnect'), {
              className: 'dshcb-ghost',
              disabled: isBusy('disconnect') || (!connecting && !reconnecting && controlBusy),
              onClick: () => void request('disconnect'),
            })));
      }

      function approvalModeSelect() {
        // One dropdown: the approval policy, plus the profile-wide auto-approve choice.
        const autoValue = autoApprove ? 'auto' : (nativeMode || !connected ? 'ask' : approvalValue);
        const options = [];
        if (connected && !nativeMode) {
          options.push(...approvalOptions.map(option => h('option', { key: option, value: option },
            labelFor(t, policyLabels, option))));
        } else {
          options.push(h('option', { key: 'ask', value: 'ask' }, t('approvalAskLocal')));
        }
        options.push(h('option', { key: 'auto', value: 'auto' }, t('approvalAuto')));
        return h('select', {
          className: 'dshcb-select', value: autoValue, 'aria-label': t('approvalPolicy'),
          title: autoApprove ? t('autoApproveHelp') : t('approvalPolicy'),
          disabled: controlBusy || streamError || isBusy('prefs'),
          onChange: event => void chooseApprovalMode(event.target.value),
        }, options);
      }

      function sandboxSelect() {
        return h('select', {
          className: 'dshcb-select', value: sandboxValue, 'aria-label': t('sandboxPolicy'),
          title: t('sandboxPolicy'),
          disabled: controlBusy || busy || isBusy('prefs'),
          onChange: event => chooseSandbox(event.target.value),
        },
        sandboxOptions.map(option => h('option', { key: option, value: option }, labelFor(t, sandboxLabels, option))));
      }

      function toolbar() {
        return h('div', { className: 'dshcb-toolbar' },
          h('div', { className: 'dshcb-controls' },
            h('div', { className: 'dshcb-control' },
              h('span', { className: 'dshcb-control-label' }, t('approvalPolicy')),
              h('div', { className: 'dshcb-select-wrap' }, approvalModeSelect())),
            h('div', { className: 'dshcb-control' },
              h('span', { className: 'dshcb-control-label' }, t('sandboxPolicy')),
              h('div', { className: 'dshcb-select-wrap' }, sandboxSelect())),
            h('div', { className: 'dshcb-control dshcb-control-workspace' },
              h('span', { className: 'dshcb-control-label' }, t('workspaces')),
              h('div', { className: 'dshcb-select-wrap dshcb-workspace-wrap' }, workspaceChip()))),
          h('div', { className: 'dshcb-toolbar-spacer' }),
          policyNotice && h('span', { className: 'dshcb-toast', role: 'status' }, glyph('check', 12), policyNotice),
          h('div', { className: 'dshcb-actions' },
            button(t('refresh'), {
              icon: 'refresh',
              disabled: controlBusy || isBusy('refresh'),
              onClick: () => void request('refresh'),
            })));
      }

      function waitingRow() {
        return h('div', { className: 'dshcb-waiting', role: 'status', 'aria-label': t('codexThinking') },
          h('div', { className: 'dshcb-waiting-head' },
            h('span', { className: 'dshcb-shimmer-dot', 'aria-hidden': true }),
            h('span', null, t('codexThinking'))),
          shimmerRows(3));
      }

      function recentPatch() {
        if (!connected || !patchFiles.length || (busy && snapshot.turnId !== snapshot.diff?.turnId)) return null;
        const key = turnKey;
        const expanded = patchFocus?.key === key;
        const totals = patchFiles.reduce((total, file) => ({
          added: total.added + file.added, removed: total.removed + file.removed,
        }), { added: 0, removed: 0 });
        const row = (icon, title, stats, open, onClick, count = 0) => h('button', {
          type: 'button', className: 'dshcb-patch-row', 'aria-expanded': open, onClick, title,
        }, glyph(icon), h('span', null, title),
        count > 0 && h('span', { className: 'dshcb-file-note-count', title: t('notesAttached') }, glyph('comment', 12), String(count)),
        h('span', { 'data-lines': 'add' }, '+' + stats.added),
        h('span', { 'data-lines': 'remove' }, '−' + stats.removed), glyph('chevron', 12));
        return h('section', { className: 'dshcb-turn-patch', 'aria-label': t('recentPatch') },
          row('git', t('recentPatch') + ' · ' + t('patchFiles') + ' ' + patchFiles.length, totals, expanded,
            () => setPatchFocus(expanded ? null : { key, file: patchFiles.length === 1 ? patchFiles[0].path || 0 : null })),
          expanded && h('div', { className: 'dshcb-patch-files' }, patchFiles.map((file, i) => {
            const open = file === turnFile;
            const title = file.path || t('patchPreview');
            const marked = viewed.get(reviewFileKey('recentPatch', file.path)) === turnRevision(file.revision);
            const count = notes.filter(note => note.origin === 'recentPatch' && note.path === file.path).length;
            return h('div', { key: i }, row(marked ? 'check' : 'file', title, file, open,
              () => setPatchFocus({ key, file: open ? null : file.path || i }), count),
            open && (file.path ? patchView(file.path, turnDocument, 'recentPatch') : h('pre', { className: 'dshcb-patch' }, file.patch)));
          })));
      }

      function feed() {
        const items = Array.isArray(snapshot?.items) ? snapshot.items : [];
        const previews = new Map((Array.isArray(imagePreviews) ? imagePreviews : [])
          .map(entry => [entry.id, entry.preview]));
        const last = items.length ? items[items.length - 1] : null;
        // The host streams assistant text through the same item, so a trailing assistant
        // message while the turn is running is the one that owns the caret.
        const streamingId = busy && last && last.kind === 'assistant' ? last.id : null;
        const live = Boolean(last && (last.kind === 'assistant'
          || (last.kind === 'reasoning' && last.status === 'running')
          || (last.kind === 'tool' && ['running', 'queued', 'approval'].includes(last.status))));
        const waiting = busy && !live;
        const lastReasoningId = (() => {
          for (let index = items.length - 1; index >= 0; index -= 1) {
            if (items[index]?.kind === 'reasoning') return items[index].id;
          }
          return null;
        })();
        const isHistory = item => historyLoading
          || (typeof item?.id === 'string' && historyIds.current.has(item.id));
        const rows = items.map((item, index) => {
            if (!item || typeof item !== 'object') return null;
            let child = null;
            if (item.kind === 'tool') {
              child = h(ToolRow, {
                item, t, disabled: controlBusy || streamError || isBusy('approve') || Boolean(inputRequest || confirm),
                act: stableHandlers.current.request,
              });
            } else if (item.kind === 'reasoning') {
              const isLast = item.id === lastReasoningId;
              child = h(ReasoningRow, {
                item, t,
                open: openReasoning[item.id] ?? isLast,
                elapsed: reasoningElapsed[item.id],
                isLast,
                onToggle: stableHandlers.current.toggleReasoning,
              });
            } else if (item.kind === 'user' && !String(item.text ?? '').trim() && !item.files?.length) {
              return null;
            } else if (item.kind === 'image') {
              child = h(FeedImage, { item, t, preview: previews.get(item.id), onOpen: setLightbox });
            } else if (item.kind === 'notice') {
              child = h(FeedNotice, { item, t });
            } else {
              child = h(MessageRow, {
                item, t, files, streaming: item.id === streamingId,
                reuse: connected ? stableHandlers.current.appendDraft : null,
                implement: item.proposedPlan && last === item && planSupported && !blocked
                  ? stableHandlers.current.implementPlan : null,
              });
            }
            if (!child) return null;
            const history = isHistory(item);
            return h('div', {
              key: 'feed-' + String(item.id ?? index),
              className: 'dshcb-feed-item',
              'data-approval': item === pendingApproval,
              'data-match': matchId !== undefined && item.id === matchId,
              'data-history': history ? 'true' : 'false',
            }, child);
          });
        return h('div', { className: 'dshcb-feed', 'aria-label': t('panel') },
          historyLoading && h('div', { className: 'dshcb-history-loading', role: 'status' },
            h('span', { className: 'dshcb-dots', 'aria-hidden': true }, h('i'), h('i'), h('i')),
            h('span', null, t('historyLoading'))),
          activityGroups(items, rows, matchId, t),
          recentPatch(),
          waiting && !pendingApproval && waitingRow(),
          commandNotices.map(notice => h('div', {
            key: notice.id, className: 'dshcb-notice', 'data-tone': notice.tone, role: 'status',
          }, h(Icon, { name: 'info', size: 14 }), h('span', null, notice.text))));
      }

      function body() {
        const suggestions = [t('suggestInspect'), t('suggestExplain'), t('suggestTests')];
        return h('div', { className: 'dshcb-scroll', ref: pane, onScroll: event => {
          const el = event.currentTarget;
          stickToEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
          setShowJump(!stickToEnd.current);
        } },
        h('div', { className: 'dshcb-flow' },
          !snapshot && h('div', { className: 'dshcb-empty', role: 'status' }, t('loading')),
          snapshot && !connected && !reconnectView && setupCard(),
          welcome && h('div', { className: 'dshcb-empty' },
            h('h2', null, t('readyTitle')),
            h('div', { className: 'dshcb-suggestions' },
              suggestions.map(text => h('button', {
                key: text, type: 'button', className: 'dshcb-suggestion',
                onClick: () => appendDraft(text),
              }, text)))),
          connected && !binding?.native && !binding?.commandToolEnabled
            && h('p', { className: 'dshcb-note' }, t('commandNeedsNewThread')),
          review && h(ReviewBanner, { review, t, files }),
          plan && h(PlanCard, { plan, t }),
          feed()));
      }

      function palettePanel() {
        return h('div', { className: 'dshcb-palette', role: 'listbox', 'aria-label': t('commands') },
          h('div', { className: 'dshcb-palette-head' }, t('commandHint')),
          slashMatches.map((id, index) => h('button', {
            key: id, type: 'button', role: 'option', 'aria-selected': index === paletteSelection,
            'data-active': index === paletteSelection ? 'true' : 'false',
            className: 'dshcb-palette-item',
            onMouseDown: event => event.preventDefault(),
            onClick: () => void executeCommand(id),
          },
          h('span', { className: 'dshcb-palette-cmd' }, '/' + id),
          h('span', { className: 'dshcb-palette-desc' }, t(commandKeys[id])))));
      }

      function stopTurn() {
        // Stopping a job should not immediately launch its next queued instruction.
        if (queue.items.length) followUps.pause(true);
        void request('stop');
      }

      function jumpToApproval() {
        const row = pane.current?.querySelector('[data-approval="true"]');
        if (!row) return;
        setMobileNav(false);
        setHeaderMenu(false);
        setModelMenu(false);
        const details = row.querySelector('details');
        if (details) details.open = true;
        stickToEnd.current = false;
        row.scrollIntoView({ block: 'center' });
        const controls = row.querySelector('.dshcb-decision');
        controls?.scrollIntoView({ block: 'nearest' });
        controls?.focus({ preventScroll: true });
      }

      function turnProgress(hasInput) {
        if (!busy && !pendingApproval) return null;
        const active = pendingApproval || feedItems.findLast(item => item?.kind === 'tool' && item.status === 'running');
        const label = pendingApproval ? t('waiting') : active ? t('runningActions') : t('progressWorking');
        const detail = active?.command || active?.path || active?.name;
        return h('div', { className: 'dshcb-progress', 'data-attention': Boolean(pendingApproval) },
          pendingApproval ? glyph('shield') : h('i', { className: 'dshcb-shimmer-dot', 'aria-hidden': true }),
          h('span', { role: 'status' }, label, detail ? ' · ' + String(detail).split('\n', 1)[0].slice(0, 120) : ''),
          snapshot?.turnStartedAt && h(TurnElapsed, { startedAt: snapshot.turnStartedAt, label: t('elapsedTime') }),
          pendingApproval && button(t('progressReview'), { className: 'dshcb-ghost', onClick: jumpToApproval }),
          busy && hasInput && button(t('stop'), { className: 'dshcb-ghost', icon: 'stop',
            disabled: controlBusy || isBusy('stop'), onClick: stopTurn }));
      }

      function queuedChips() {
        if (!queued.length && !queue.sending) return null;
        const action = (label, icon, onClick, disabled = false) => button(null, {
          className: 'dshcb-ghost', title: t(label), 'aria-label': t(label), icon, onClick, disabled,
        });
        return h('div', { className: 'dshcb-queue', 'aria-label': t('queueTitle') },
          h('div', { className: 'dshcb-queue-head' },
            h('span', { className: 'dshcb-queue-title' },
              t(queue.sending ? 'sendingQueued' : queue.paused ? 'pausedQueue' : 'queueTitle'),
              queued.length > 0 ? ' · ' + queued.length : ''),
            queued.length > 0 && button(t(queue.paused ? 'resumeQueue' : 'pauseQueue'), {
              className: 'dshcb-ghost', onClick: () => followUps.pause(!queue.paused),
              disabled: Boolean(queue.steering || queue.editing),
            })),
          queue.error && h('div', { className: 'dshcb-note', role: 'alert' },
            errorText(t, queue.error) + ' ' + t('queueCheck')),
          h('div', { role: 'list' }, queued.map((entry, index) => {
            const editing = queue.editing?.id === entry.id;
            const locked = Boolean(queue.steering || queue.editing);
            const maySteer = busy && steerSupported && entry.text && !entry.entries.length;
            const attachmentNames = entry.entries.map(file => file.name).join(', ');
            const title = [entry.text, attachmentNames].filter(Boolean).join(' · ');
            const canSave = editing && (queue.editing.text.trim() || entry.entries.length);
            return h('div', { key: entry.id, role: 'listitem', className: 'dshcb-queue-chip' },
              h('span', { className: 'dshcb-queue-label' }, t('queuedChip'), ' ', index + 1),
              editing ? h('div', { className: 'dshcb-queue-edit' },
                h('textarea', {
                  autoFocus: true, rows: 2, maxLength: 12000, 'aria-label': t('editQueued'), value: queue.editing.text,
                  onChange: e => followUps.edit({ id: entry.id, text: e.target.value }),
                  onKeyDown: e => {
                    if (e.nativeEvent?.isComposing || e.keyCode === 229) return;
                    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); followUps.edit(null); }
                    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (canSave) followUps.save(); }
                  },
                }),
                action('save', 'check', followUps.save, !canSave),
                action('cancel', 'close', () => followUps.edit(null)))
                : h('span', { className: 'dshcb-queue-text', title }, title),
              !editing && h('div', { className: 'dshcb-queue-actions' },
                index > 0 && action('prioritize', 'arrowUp', () => followUps.moveUp(entry.id), locked),
                action('editQueued', 'edit', () => followUps.edit({ id: entry.id, text: entry.text }), locked),
                maySteer && action('steerNow', 'hand', () => void followUps.steer(entry.id),
                  locked || controlBusy || streamError || isBusy('steer')),
                action('queuedCancel', 'close', () => followUps.remove(entry.id), locked)));
          })));
      }

      function mentionOptionRow(option, index) {
        const active = index === mentionSelection;
        const prefix = mentionPrefix(option.kind);
        const iconName = option.kind === 'dir' ? 'folder'
          : option.kind === 'skill' ? 'spark'
            : option.kind === 'app' ? 'globe'
              : option.kind === 'plugin' ? 'spark'
                : option.kind === 'branch' ? 'branch' : 'file';
        const detail = typeof option.entry.description === 'string' && option.entry.description
          ? option.entry.description
          : (typeof option.entry.detail === 'string' ? option.entry.detail : '');
        return h('button', {
          key: option.key, type: 'button', role: 'option', 'aria-selected': active,
          'data-active': active ? 'true' : 'false', 'data-kind': option.kind,
          className: 'dshcb-mention-item',
          onMouseDown: event => event.preventDefault(),
          onClick: () => insertMention(option),
        },
        glyph(iconName, 14),
        h('span', { className: 'dshcb-mention-path' },
          prefix && h('span', { className: 'dshcb-mention-prefix' }, prefix),
          mentionOptionLabel(option)),
        detail && h('span', { className: 'dshcb-mention-detail' }, detail));
      }

      function mentionPanel() {
        if (!mention) return null;
        const section = (title, kinds) => {
          const list = mentionOptions.filter(option => kinds.includes(option.kind));
          if (!list.length) return [];
          return [h('div', { key: 'mention-head-' + title, className: 'dshcb-mention-head' }, title),
            ...list.map(option => mentionOptionRow(option, mentionOptions.indexOf(option)))];
        };
        return h('div', {
          className: 'dshcb-mention', role: 'listbox', 'aria-label': t('mentionTitle'),
          'data-failed': mention.failed ? 'true' : 'false',
        },
        h('div', { className: 'dshcb-mention-title' },
          t('mentionTitle'), mention.loading ? ' \u2026' : ''),
        mention.loading && !mentionOptions.length
          && h('div', { className: 'dshcb-mention-empty' }, t('mentionLoading')),
        !mention.loading && mention.failed
          && h('div', { className: 'dshcb-mention-empty', role: 'alert' }, t('mentionFailed')),
        !mention.loading && !mention.failed && !mentionOptions.length
          && h('div', { className: 'dshcb-mention-empty' }, t('mentionEmpty')),
        ...mentionSections.flatMap(entry => section(t(entry.title), entry.kinds)),
        mentionOptions.length > 0 && h('div', { className: 'dshcb-mention-hint' }, t('mentionHint')));
      }

      function modelChip() {
        const label = currentModel?.displayName || binding?.model || t('model');
        const effortId = binding?.effort || currentModel?.defaultEffort || '';
        const effortLabel = shortEffortLabel(effortId);
        return h('div', { className: 'dshcb-model-wrap' },
          h('button', {
            type: 'button', className: 'dshcb-model-chip', 'aria-label': t('modelChip'),
            'aria-haspopup': 'menu', 'aria-expanded': modelMenu ? 'true' : 'false',
            disabled: !connected || controlBusy || isBusy('model'),
            title: [label, effortLabel].filter(Boolean).join(' \u00b7 '),
            onClick: () => setModelMenu(open => !open),
          },
          h('span', { className: 'dshcb-model-name' }, label),
          effortLabel && h('span', { className: 'dshcb-model-effort' }, ' \u00b7 ' + effortLabel)),
          modelMenu && modelMenuPanel());
      }

      function modelMenuPanel() {
        const option = (value, key) => h('button', {
          key, type: 'button', role: 'menuitemradio',
          'aria-checked': value.id === (key.startsWith('effort-') ? binding?.effort : binding?.model)
            ? 'true' : 'false',
          'data-active': value.id === (key.startsWith('effort-') ? binding?.effort : binding?.model)
            ? 'true' : 'false',
          className: 'dshcb-model-option',
          onMouseDown: event => event.preventDefault(),
          onClick: () => {
            setModelMenu(false);
            if (key.startsWith('effort-')) void chooseEffort(value.id);
            else void chooseModel(value.id);
          },
        },
        h('span', { className: 'dshcb-model-option-name' },
          key.startsWith('effort-') ? shortEffortLabel(value.id) : (value.displayName || value.id)),
        value.description && h('span', { className: 'dshcb-model-option-desc' }, value.description));
        return h('div', { className: 'dshcb-model-menu', role: 'menu', 'aria-label': t('modelMenu') },
          h('div', { className: 'dshcb-model-menu-head' }, t('model')),
          models.length === 0 && h('div', { className: 'dshcb-model-menu-empty' }, t('noModels')),
          models.map(model => option(model, 'model-' + model.id)),
          efforts.length > 0 && h('div', { className: 'dshcb-model-menu-head' }, t('effort')),
          efforts.map(effort => option(effort, 'effort-' + effort.id)));
      }

      function composer() {
        const hasInput = Boolean(draft.trim()) || attachments.length > 0;
        const stopMode = busy && !hasInput;
        const sendDisabled = streamError || (!hasInput && !busy) || controlBusy
          || Boolean(queue.sending || queue.steering) || isBusy('steer')
          || (!busy && isBusy('send'));
        return h('div', { className: 'dshcb-composer' },
          h('div', { className: 'dshcb-compose-area' },
            mention && mentionPanel(),
            paletteOpen && palettePanel(),
            h('input', {
              ref: fileInput, type: 'file', multiple: true, tabIndex: -1,
              style: { display: 'none' }, 'aria-hidden': true,
              onChange: event => {
                const files = event.target?.files;
                if (event.target && 'value' in event.target) event.target.value = '';
                void addFiles(files);
              },
            }),
            attachmentError && h('div', { className: 'dshcb-attach-error', role: 'alert' }, t(attachmentError)),
            turnProgress(hasInput),
            notesButton(),
            queuedChips(),
            h('div', {
              className: 'dshcb-compose-box', 'data-dragging': dragging ? 'true' : 'false',
              onDragOver: event => {
                event.preventDefault();
                if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
                if (!dragging) setDragging(true);
              },
              onDragLeave: () => setDragging(false),
              onDrop: event => {
                event.preventDefault();
                setDragging(false);
                void addFiles(event.dataTransfer?.files);
              },
            },
            attachments.length > 0 && h('div', { className: 'dshcb-attachments' },
              attachments.map(entry => h('div', {
                key: entry.id, className: 'dshcb-attachment', 'data-kind': entry.kind === 'text' ? 'file' : 'image',
              },
              entry.kind === 'text'
                ? h('span', { className: 'dshcb-attachment-icon', 'aria-hidden': true }, glyph('file', 15))
                : h('img', { className: 'dshcb-attachment-thumb', src: entry.dataUrl, alt: entry.name }),
              h('div', { className: 'dshcb-attachment-meta' },
                h('span', { className: 'dshcb-attachment-name', title: entry.name }, entry.name),
                entry.size > 0 && h('span', { className: 'dshcb-attachment-size' }, formatBytes(entry.size))),
              button(null, {
                className: 'dshcb-ghost dshcb-attachment-remove', icon: 'close',
                title: entry.kind === 'text' ? t('fileRemove') : t('imageRemove'),
                'aria-label': (entry.kind === 'text' ? t('fileRemove') : t('imageRemove')) + ': ' + entry.name,
                onClick: () => removeAttachment(entry.id),
              })))),
            h('div', { className: 'dshcb-prompt-row' },
              h('textarea', {
                className: 'dshcb-text', rows: 1, maxLength: 12000, value: draft, ref: composerRef,
                'aria-label': t('placeholder'), placeholder: t('placeholder'),
                onChange: event => {
                  const value = event.target.value;
                  setDraft(value);
                  persistDraft(value);
                  setPaletteDismissed(false);
                  setPaletteIndex(0);
                  syncMention(value, event.target.selectionStart);
                },
                onPaste: event => {
                  const clipboard = event.clipboardData;
                  if (!clipboard) return;
                  const files = [];
                  for (const item of Array.from(clipboard.items ?? [])) {
                    if (!item || item.kind !== 'file' || !String(item.type ?? '').startsWith('image/')) continue;
                    const file = typeof item.getAsFile === 'function' ? item.getAsFile() : null;
                    if (file) files.push(file);
                  }
                  if (!files.length) {
                    for (const file of Array.from(clipboard.files ?? [])) {
                      if (file && String(file.type ?? '').startsWith('image/')) files.push(file);
                    }
                  }
                  if (!files.length) return;
                  event.preventDefault?.();
                  void addFiles(files);
                },
                onKeyDown: event => {
                  if (event.nativeEvent?.isComposing || event.isComposing || event.keyCode === 229) return;
                  if (event.key === 'ArrowUp' && !draft && !attachments.length && !mention
                    && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                    const previous = feedItems.findLast(item => item?.kind === 'user' && item.text?.trim());
                    if (previous) { event.preventDefault(); appendDraft(previous.text); }
                    return;
                  }
                  if (mention && mentionOptions.length) {
                    if (event.key === 'ArrowDown') {
                      event.preventDefault();
                      setMention(current => current ? {
                        ...current,
                        selected: ((current.selected ?? 0) + 1) % mentionOptions.length,
                      } : current);
                      return;
                    }
                    if (event.key === 'ArrowUp') {
                      event.preventDefault();
                      setMention(current => current ? {
                        ...current,
                        selected: ((current.selected ?? 0) - 1 + mentionOptions.length) % mentionOptions.length,
                      } : current);
                      return;
                    }
                    if ((event.key === 'Enter' && !event.shiftKey) || event.key === 'Tab') {
                      event.preventDefault();
                      insertMention(mentionOptions[mentionSelection]);
                      return;
                    }
                  }
                  if (mention && event.key === 'Escape') {
                    event.preventDefault();
                    closeMention();
                    return;
                  }
                  if (paletteOpen && slashMatches.length) {
                    if (event.key === 'ArrowDown') {
                      event.preventDefault();
                      setPaletteIndex((paletteSelection + 1) % slashMatches.length);
                      return;
                    }
                    if (event.key === 'ArrowUp') {
                      event.preventDefault();
                      setPaletteIndex((paletteSelection - 1 + slashMatches.length) % slashMatches.length);
                      return;
                    }
                    if (event.key === 'Escape') {
                      event.preventDefault();
                      setPaletteDismissed(true);
                      return;
                    }
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      void executeCommand(slashMatches[paletteSelection]);
                      return;
                    }
                  }
                  if (event.key !== 'Enter') return;
                  const modified = event.metaKey || event.ctrlKey;
                  if (!modified && event.shiftKey) return;
                  // In Cmd/Ctrl+Enter mode a plain Enter stays a newline; only the modified
                  // chord sends. In Enter mode both plain Enter and the chord send.
                  if (clientSettings.sendShortcut === 'cmdEnter' && !modified) return;
                  event.preventDefault();
                  void submitComposer();
                },
              })),
            h('div', { className: 'dshcb-compose-bar' },
              h('div', { className: 'dshcb-compose-tools' },
                button(null, {
                  className: 'dshcb-ghost dshcb-attach-btn', icon: 'plus',
                  title: t('attachFile'), 'aria-label': t('attachFile'),
                  disabled: controlBusy || isBusy('send'),
                  onClick: () => fileInput.current?.click(),
                }),
                planSupported && button(t('planMode'), {
                  className: 'dshcb-ghost dshcb-plan-mode', icon: 'list',
                  title: t('commandPlan'), 'aria-label': t('planMode'), 'aria-pressed': planning,
                  disabled: controlBusy || streamError, onClick: () => changeMode(!planning),
                }),
                busy && steerSupported && button(t(followUpMode === 'steer' ? 'followSteerLabel' : 'followQueueLabel'), {
                  className: 'dshcb-tool-toggle', icon: 'hand',
                  title: t(followUpMode === 'steer' ? 'followUpSteerHelp' : 'followUpQueueHelp'),
                  'aria-label': t('followUpMode'),
                  'aria-pressed': followUpMode === 'steer' ? 'true' : 'false',
                  'data-mode': followUpMode,
                  onClick: () => setFollowUpMode(mode => (mode === 'steer' ? 'queue' : 'steer')),
                })),
              h('div', { className: 'dshcb-compose-spacer' }),
              modelChip(),
              stopMode
                ? button(null, {
                  className: 'dshcb-send-btn dshcb-stop-btn', icon: 'stop',
                  title: t('stop'), 'aria-label': t('stop'),
                  disabled: controlBusy || isBusy('stop'),
                  onClick: stopTurn,
                }, true, true)
                : button(null, {
                  className: 'dshcb-send-btn', icon: 'arrowUp',
                  title: t('send'), 'aria-label': t('send'), disabled: sendDisabled,
                  onClick: () => void submitComposer(),
                }, true, true)))));
      }

      function statusLine() {
        const hasContext = Number.isFinite(contextTokens);
        if (!totalUsage && !limits?.primary && !limits?.secondary && !hasContext) return null;
        const tokenText = totalUsage && (formatCount(totalUsage.totalTokens ?? (totalUsage.inputTokens + totalUsage.outputTokens))
          + (totalUsage.cachedInputTokens ? ' \u00b7 ' + t('cached') + ' ' + formatCount(totalUsage.cachedInputTokens) : ''));
        const contextLabel = hasContext
          ? t('context') + ' ' + (contextPercent !== null ? contextPercent + '%' : formatCount(contextTokens))
          : null;
        return h('div', { className: 'dshcb-status', 'aria-label': t('usage') },
          totalUsage && h('span', { className: 'dshcb-chip' }, glyph('spark', 11), t('tokens') + ': ' + tokenText),
          limits?.primary && meter(t('limitPrimary'), remainingQuota(limits.primary)),
          limits?.secondary && meter(t('limitSecondary'), remainingQuota(limits.secondary)),
          contextLabel && h('span', { className: 'dshcb-chip dshcb-context-chip', title: t('usage') },
            glyph('spark', 11), contextLabel));
      }

      function footer() {
        if (!connected && !notice) return null;
        return h('footer', { className: 'dshcb-footer' },
          showJump && connected && button(null, { className: 'dshcb-jump', icon: 'down',
            'aria-label': t('jumpLatest'), title: t('jumpLatest'), onClick: goLatest }),
          notice && h('div', { className: 'dshcb-error', role: 'alert' },
            notice, errorHint && h('span', { className: 'dshcb-probe-hint' }, errorHint)),
          connected && composer(),
          connected && h('div', { className: 'dshcb-bottom' }, toolbar(), statusLine()));
      }

      function workspaceOverlay() {
        if (!workspaceOpen) return null;
        const entries = saved;
        const current = binding && (connected || connecting || reconnecting || reconnectView) ? binding : null;
        const hostError = error ? errorText(t, error) : '';
        const inlineError = workspaceError
          ? (hostError && hostError !== workspaceError ? workspaceError + ' ' + hostError : workspaceError)
          : hostError;
        const busyBlocked = busy || connecting || reconnecting || workspaceBusy !== null
          || controlBusy || streamError;
        return h('div', {
          className: 'dshcb-overlay dshcb-overlay-center dshcb-workspace-overlay', role: 'dialog',
          'aria-modal': 'true', 'aria-label': t('workspaces'),
          onClick: event => { if (event.target === event.currentTarget) closeWorkspaceManager(); },
        },
        h('div', { className: 'dshcb-modal dshcb-workspace-modal' },
          h('div', { className: 'dshcb-modal-head' },
            h('strong', null, t('workspaces')),
            button(null, {
              className: 'dshcb-ghost', icon: 'close', 'aria-label': t('close'),
              onClick: () => closeWorkspaceManager(),
            })),
          inlineError && h('div', { className: 'dshcb-workspace-error', role: 'alert' }, inlineError),
          h('div', { className: 'dshcb-workspace-section' },
            h('div', { className: 'dshcb-workspace-section-head' }, t('currentWorkspace')),
            current
              ? h('div', { className: 'dshcb-workspace-current' },
                h('div', { className: 'dshcb-workspace-title' },
                  workspaceBasename(current.workspace),
                  current.native && h('span', { className: 'dshcb-badge dshcb-badge-accent' },
                    t('nativeWorkspace'))),
                h('div', { className: 'dshcb-workspace-fullpath', title: current.workspace },
                  [current.alias, current.workspace].filter(Boolean).join(' \u00b7 ')),
                h('div', { className: 'dshcb-actions' },
                  button(t('switchWorkspace'), {
                    icon: 'folder', disabled: busyBlocked,
                    onClick: () => beginWorkspaceSwitch(),
                  }),
                  connected && button(t('disconnectWorkspace'), {
                    className: 'dshcb-ghost',
                    disabled: busyBlocked || isBusy('disconnect'),
                    onClick: () => void disconnectWorkspace(),
                  })))
              : h('p', { className: 'dshcb-note' }, t('noCurrentWorkspace')),
            busy && h('p', { className: 'dshcb-note' }, t('switchBusy'))),
          h('div', { className: 'dshcb-workspace-section' },
            h('div', { className: 'dshcb-workspace-section-head' }, t('savedWorkspaces')),
            !entries.length && h('p', { className: 'dshcb-note' }, t('noWorkspaces')),
            entries.map(entry => {
              const isCurrent = workspaceEntryIsCurrent(entry);
              return h('div', {
                key: entry.alias + '\u0000' + entry.workspace,
                className: 'dshcb-workspace-row',
                'data-current': isCurrent ? 'true' : 'false',
              },
              h('button', {
                type: 'button', className: 'dshcb-workspace-main',
                disabled: isCurrent || busyBlocked, title: entry.workspace,
                onClick: () => void switchWorkspace(entry),
              },
              h('span', { className: 'dshcb-workspace-name' }, workspaceBasename(entry.workspace)),
              h('span', { className: 'dshcb-workspace-alias' }, entry.alias),
              entry.native && h('span', { className: 'dshcb-badge dshcb-badge-accent' },
                t('nativeWorkspace')),
              h('span', { className: 'dshcb-workspace-fullpath' }, entry.workspace),
              Number.isFinite(entry.lastUsedAt) && h('span', { className: 'dshcb-workspace-used' },
                fill(t('workspaceLastUsed'), { time: lastUsedLabel(entry.lastUsedAt) }))),
              button(null, {
                className: 'dshcb-ghost dshcb-workspace-remove', icon: 'trash',
                'aria-label': t('removeWorkspace') + ': ' + workspaceBasename(entry.workspace),
                title: t('removeWorkspace'),
                disabled: busyBlocked,
                onClick: () => askRemoveWorkspace(entry),
              }));
            })),
          h('form', {
            className: 'dshcb-workspace-add',
            onSubmit: event => void addWorkspaceEntry(event),
          },
          h('div', { className: 'dshcb-workspace-section-head' }, t('addWorkspace')),
          h('label', { className: 'dshcb-label' }, t('hostAlias'),
            h('input', {
              className: 'dshcb-input', value: addAlias, list: 'dshcb-workspace-aliases',
              autoComplete: 'off', spellCheck: false, placeholder: 'codex-vps', maxLength: 128,
              onChange: event => setAddAlias(event.target.value),
            }),
            h('datalist', { id: 'dshcb-workspace-aliases' },
              [...new Set(entries.map(entry => entry.alias).filter(Boolean))].map(name =>
                h('option', { key: name, value: name })))),
          h('label', { className: 'dshcb-label' }, t('workspacePath'),
            h('div', { className: 'dshcb-workspace-path-row' },
              h('input', {
                className: 'dshcb-input', value: addPath, autoComplete: 'off', spellCheck: false,
                placeholder: '/path/to/project', maxLength: 2048,
                onChange: event => setAddPath(event.target.value),
              }),
              button(t('browse'), {
                className: 'dshcb-ghost', icon: 'folder',
                disabled: workspaceBusy !== null,
                onClick: () => void openDirectoryBrowser(),
              }))),
          h('p', { className: 'dshcb-hint' }, t('workspacePathHelp')),
          h('div', { className: 'dshcb-actions' },
            button(t('addAndConnect'), { type: 'submit', disabled: busyBlocked }, true, true),
            button(t('cancel'), { className: 'dshcb-ghost', onClick: () => closeWorkspaceManager() })))));
      }

      function browseOverlay() {
        if (!browse) return null;
        return h('div', {
          className: 'dshcb-overlay dshcb-overlay-center dshcb-browse-overlay', role: 'dialog',
          'aria-modal': 'true', 'aria-label': t('selectFolder'),
          onClick: event => { if (event.target === event.currentTarget) closeBrowse(); },
        },
        h('div', { className: 'dshcb-modal dshcb-browse-modal' },
          h('div', { className: 'dshcb-modal-head' },
            h('strong', null, t('selectFolder')),
            button(null, {
              className: 'dshcb-ghost', icon: 'close', 'aria-label': t('close'),
              onClick: () => closeBrowse(),
            })),
          h('div', { className: 'dshcb-browse-path', title: browse.path || '' },
            browse.path || t('loadingDirectories')),
          browse.loading && h('div', { className: 'dshcb-browse-empty' }, t('loadingDirectories')),
          browse.error && h('div', { className: 'dshcb-workspace-error', role: 'alert' }, browse.error),
          !browse.loading && !browse.error && !browse.entries.length
            && h('div', { className: 'dshcb-browse-empty' }, t('noFolders')),
          !browse.loading && !browse.error && h('div', { className: 'dshcb-browse-list' },
            browse.parent && h('button', {
              type: 'button', className: 'dshcb-browse-item',
              onClick: () => void loadDirectories(browse.parent),
            }, glyph('arrowUp', 14), h('span', null, t('parentFolder'))),
            browse.entries.map(entry => h('button', {
              key: entry.path, type: 'button', className: 'dshcb-browse-item',
              title: entry.path,
              onClick: () => void loadDirectories(entry.path),
            }, glyph('folder', 14), h('span', null, entry.name || workspaceBasename(entry.path))))),
          h('div', { className: 'dshcb-actions' },
            button(t('selectFolder'), {
              disabled: browse.loading || Boolean(browse.error) || !browse.path,
              onClick: () => chooseBrowseDirectory(),
            }, true, true),
            button(t('cancel'), { className: 'dshcb-ghost', onClick: () => closeBrowse() }))));
      }

      function statusOverlay() {
        const rows = [];
        const accountText = [account?.email, account?.planType].filter(Boolean).join(' \u00b7 ');
        rows.push([t('statusAccount'), accountText || t('statusNoAccount')]);
        const primary = remainingQuota(limits?.primary);
        const secondary = remainingQuota(limits?.secondary);
        if (Number.isFinite(primary) || Number.isFinite(secondary)) {
          rows.push([t('statusLimits'), [
            t('limitPrimary') + ' ' + (Number.isFinite(primary) ? Math.round(primary) + '%' : '\u2014'),
            t('limitSecondary') + ' ' + (Number.isFinite(secondary) ? Math.round(secondary) + '%' : '\u2014'),
          ].join(' \u00b7 ')]);
        }
        const totalTokens = totalUsage
          ? (totalUsage.totalTokens ?? ((totalUsage.inputTokens ?? 0) + (totalUsage.outputTokens ?? 0))) : null;
        rows.push([t('statusUsage'), [
          totalTokens ? t('statusTokens') + ' ' + formatCount(totalTokens) : null,
          Number.isFinite(contextTokens)
            ? t('statusContext') + ' ' + (contextPercent !== null ? contextPercent + '%' : formatCount(contextTokens)) : null,
        ].filter(Boolean).join(' \u00b7 ') || t('noUsage')]);
        rows.push([t('statusThread'), [
          thread?.id || binding?.threadId, thread?.model || binding?.model,
        ].filter(Boolean).join(' \u00b7 ') || '\u2014']);
        rows.push([t('statusPolicy'),
          labelFor(t, policyLabels, thread?.approvalPolicy || approvalValue) + ' \u00b7 '
            + labelFor(t, sandboxLabels, thread?.sandbox || sandboxValue)]);
        rows.push([t('autoApprove'), autoApprove ? t('autoApproveOn') : t('autoApproveOff')]);
        rows.push([t('statusConnection'),
          [binding?.alias, binding?.workspace].filter(Boolean).join(' \u00b7 ') || '\u2014']);
        return h('div', {
          className: 'dshcb-overlay dshcb-overlay-center dshcb-status-overlay', role: 'dialog',
          'aria-modal': 'true', 'aria-label': t('statusTitle'),
          onClick: event => { if (event.target === event.currentTarget) setStatusOpen(false); },
        },
        h('div', { className: 'dshcb-modal' },
          h('div', { className: 'dshcb-modal-head' },
            h('strong', null, t('statusTitle')),
            button(null, {
              className: 'dshcb-ghost', icon: 'close', 'aria-label': t('close'),
              onClick: () => setStatusOpen(false),
            })),
          h('dl', { className: 'dshcb-status-list' }, rows.map(([label, value]) => h('div', {
            key: label, className: 'dshcb-status-row',
          }, h('dt', null, label), h('dd', null, value))))));
      }

      function settingsOverlay() {
        const notifyHint = !notificationsSupported ? t('settingsNotificationsUnsupported')
          : notificationsDenied ? t('settingsNotificationsDenied') : t('settingsNotificationsHelp');
        const notifyDisabled = !notificationsSupported
          || (notificationsDenied && clientSettings.notifications !== true);
        return h('div', {
          className: 'dshcb-overlay dshcb-overlay-center dshcb-settings-overlay', role: 'dialog',
          'aria-modal': 'true', 'aria-label': t('settings'),
          onClick: event => { if (event.target === event.currentTarget) closeSettings(); },
        },
        h('div', { className: 'dshcb-modal dshcb-settings-modal', ref: settingsModal },
          h('div', { className: 'dshcb-modal-head' },
            h('strong', null, t('settings')),
            button(null, {
              className: 'dshcb-ghost', icon: 'close', 'aria-label': t('close'),
              onClick: () => closeSettings(),
            })),
          h('div', { className: 'dshcb-drawer-section' },
            connected && button(t('keyboardShortcuts'), {
              className: 'dshcb-ghost', icon: 'list',
              onClick: () => { closeSettings(); showQuick('shortcuts'); },
            }),
            h('div', { className: 'dshcb-setting-row' },
              h('div', { className: 'dshcb-setting-text' },
                h('span', { className: 'dshcb-setting-label' }, t('settingsSendShortcut')),
                h('span', { className: 'dshcb-setting-help' }, t('settingsSendHelp'))),
              h('select', {
                className: 'dshcb-select', value: clientSettings.sendShortcut,
                'aria-label': t('settingsSendShortcut'),
                onChange: event => updateClientSettings({ sendShortcut: event.target.value }),
              },
              h('option', { value: 'enter' }, t('settingsSendEnter')),
              h('option', { value: 'cmdEnter' }, t('settingsSendCmdEnter')))),
            h('div', { className: 'dshcb-setting-row' },
              h('div', { className: 'dshcb-setting-text' },
                h('span', { className: 'dshcb-setting-label' }, t('settingsFollowUp')),
                h('span', { className: 'dshcb-setting-help' }, t('settingsFollowUpHelp'))),
              h('select', {
                className: 'dshcb-select', value: clientSettings.followUpDefault,
                'aria-label': t('settingsFollowUp'),
                onChange: event => updateClientSettings({ followUpDefault: event.target.value }),
              },
              h('option', { value: 'queue' }, t('settingsFollowUpQueue')),
              h('option', { value: 'steer' }, t('settingsFollowUpSteer')))),
            h('div', { className: 'dshcb-setting-row' },
              h('div', { className: 'dshcb-setting-text' },
                h('span', { className: 'dshcb-setting-label' }, t('settingsNotifications')),
                h('span', {
                  className: 'dshcb-setting-help',
                  'data-tone': !notificationsSupported || notificationsDenied ? 'error' : undefined,
                  role: !notificationsSupported || notificationsDenied ? 'status' : undefined,
                }, notifyHint)),
              h('button', {
                type: 'button', className: 'dshcb-switch', role: 'switch',
                'aria-checked': clientSettings.notifications ? 'true' : 'false',
                'aria-label': t('settingsNotifications'), title: t('settingsNotifications'),
                disabled: notifyDisabled,
                onClick: () => void toggleNotifications(),
              }, h('span', { className: 'dshcb-switch-thumb', 'aria-hidden': true })))),
          h('div', { className: 'dshcb-actions' },
            button(t('close'), { className: 'dshcb-ghost', onClick: () => closeSettings() }))));
      }

      function projectOverlay() {
        const { target, tabs, revision, scope } = project;
        const expected = { connectionId, threadId: binding.threadId };
        const iconButton = (label, icon, onClick) => button(null, {
          className: 'dshcb-ghost', icon, title: t(label), 'aria-label': t(label), onClick,
        });
        return h('div', {
          className: 'dshcb-overlay dshcb-review-pane dshcb-files-pane', role: 'dialog', 'aria-label': t('fileTree'),
          onClick: e => { if (e.target === e.currentTarget) closeProject(); },
        }, h('div', { className: 'dshcb-drawer' },
          h('div', { className: 'dshcb-project-head' },
            button(t('sourceFiles'), { icon: 'folder', className: 'dshcb-ghost', title: t('fileTree'),
              'aria-pressed': !target, onClick: () => openProject(null) }),
            changesCapable && button(t('changesTitle'), { icon: 'git', className: 'dshcb-ghost', onClick: openChanges }),
            h('span', { className: 'dshcb-project-spacer' }),
            iconButton('projectFiles', 'search', () => showQuick('files')),
            iconButton('refresh', 'refresh', refreshProject),
            iconButton('close', 'close', () => { closeProject(); focusComposer(); })),
          tabs.length > 0 && h('div', { className: 'dshcb-file-tabs' }, tabs.map(path => h('div', {
            key: path, 'data-current': target?.path === path,
          }, h('button', {
            type: 'button', title: path, 'aria-pressed': target?.path === path,
            onClick: () => { if (path !== target?.path) openProject({ path }); },
          }, path.split('/').at(-1)), h('button', {
            type: 'button', 'aria-label': t('closeFile') + ' ' + path, title: t('closeFile'),
            onClick: () => closeProjectTab(path),
          }, glyph('close', 12))))),
          project.tree && h('div', { className: 'dshcb-tree-scroll', hidden: Boolean(target) },
            h('div', { className: 'dshcb-tree-title', title: binding.workspace }, workspaceBasename(binding.workspace)),
            h(ProjectDirectory, { key: scope, revision, path: '.', expected, open: openProject, t })),
          target && h('div', { className: 'dshcb-source-head' },
            h('span', { title: target.path }, target.path),
            button(t('addFileRef'), { icon: 'plus', className: 'dshcb-ghost',
              onClick: () => insertProjectText('@' + quoteMentionPath(target.path) + ' ') })),
          target && h(ProjectFile, { key: JSON.stringify([scope, target]), t, target, expected, revision,
            remaining: 12000 - (draft ? draft.length + 2 : 0), insert: insertProjectText })));
      }

      function changesGroups() {
        const status = changesState.status;
        if (!status || typeof status !== 'object') return [];
        const pick = key => (Array.isArray(status[key]) ? status[key].filter(entry => entry && typeof entry.path === 'string') : []);
        return [
          { key: 'staged', title: t('changesStaged'), staged: true, entries: pick('staged'), action: 'unstage', actionLabel: t('unstage') },
          { key: 'unstaged', title: t('changesUnstaged'), staged: false, entries: pick('unstaged'), action: 'stage', actionLabel: t('stage') },
          { key: 'untracked', title: t('changesUntracked'), staged: false, entries: pick('untracked'), action: 'stage', actionLabel: t('stage') },
        ];
      }

      function changeRow(entry, group) {
        const path = entry.path;
        const untracked = group.key === 'untracked';
        const origin = gitOrigin({ staged: group.staged, untracked });
        const version = viewed.get(reviewFileKey(origin, path));
        const count = notes.filter(note => note.path === path && note.origin === origin).length;
        const selected = changesState.selected
          && changesState.selected.path === path && gitOrigin(changesState.selected) === origin;
        const status = typeof entry.status === 'string' && entry.status
          ? entry.status : (group.key === 'untracked' ? '??' : '');
        return h('button', {
          key: group.key + ':' + path, type: 'button', className: 'dshcb-change-row',
          'data-selected': selected ? 'true' : 'false', 'aria-current': selected ? 'true' : undefined, title: path,
          onClick: () => void selectChange(path, group.staged, untracked),
        },
        h('span', { className: 'dshcb-change-status', 'data-status': status }, status || '\u2022'),
        h('span', { className: 'dshcb-change-path' }, path),
        count > 0 && h('span', { className: 'dshcb-file-note-count', title: t('notesAttached') }, glyph('comment', 12), String(count)),
        version && (!selected || version === gitDocument?.revision)
          && h('span', { className: 'dshcb-viewed', title: t('viewed') }, glyph('check', 13)));
      }

      function changeActions() {
        const selected = changesState.selected;
        if (!selected) return null;
        const busy = Boolean(changesState.actionBusy) || changesState.diffLoading;
        return h('div', { className: 'dshcb-change-actions' },
          files && button(t('openSource'), { icon: 'file', className: 'dshcb-ghost',
            onClick: () => openProject({ path: selected.path }) }),
          selected.staged
            ? button(t('unstage'), {
              disabled: busy, onClick: () => void changesAction('unstage', selected.path),
            })
            : button(t('stage'), {
              disabled: busy, onClick: () => void changesAction('stage', selected.path),
            }),
          !selected.untracked && button(t('revert'), {
            className: 'dshcb-ghost', disabled: busy,
            onClick: () => askRevert({ path: selected.path, staged: selected.staged }),
          }));
      }

      function patchView(path, doc, origin) {
        if (!doc) return null;
        const { rows, added, removed, patch } = doc;
        const revision = origin === 'recentPatch' ? turnRevision(doc.revision) : doc.revision;
        const file = reviewFileKey(origin, path);
        const marked = viewed.get(file) === revision;
        const fileNotes = notes.filter(note => note.path === path && note.origin === origin && note.revision === revision);
        const byLine = new Map(fileNotes.map(note => [note.id, note]));
        const current = diffOptions[origin];
        const options = current?.file === file && current.revision === revision
          ? current : { file, revision, limit: 500, folded: new Set() };
        const change = patch => setDiffOptions(state => ({ ...state, [origin]: { ...options, ...patch } }));
        const toggleHunk = index => {
          const folded = new Set(options.folded);
          if (folded.has(index)) folded.delete(index);
          else folded.add(index);
          change({ folded });
        };
        const toggleViewed = () => setViewed(previous => {
          const next = new Map(previous);
          if (marked) next.delete(file);
          else next.set(file, revision);
          return next;
        });
        const lineCell = (row, column) => {
          if (!row) return h('div', { key: column, className: 'dshcb-diff-blank' });
          const before = column === 'left' || row.newLine === null;
          const line = before ? row.oldLine : row.newLine;
          const location = path + ':' + line;
          const side = t(before ? 'lineBefore' : 'lineAfter');
          const code = row.line.slice(1, 501) + (row.line.length > 501 ? '…' : '');
          const id = JSON.stringify([file, revision, line, before]);
          const note = byLine.get(id);
          const label = t(note ? 'editReviewNote' : 'addReviewNote');
          return h('div', { className: 'dshcb-diff-cell', key: column || row.index },
            h('div', { className: 'dshcb-line', 'data-kind': row.kind },
              h('span', { className: 'dshcb-line-controls' },
                h('button', { type: 'button', className: 'dshcb-gutter',
                  title: t('addLine'), 'aria-label': t('addLine') + ' ' + location + ' ' + side,
                  onClick: () => {
                    if (appendDraft(t('commentDraft') + ' ' + location + ' (' + side + ')\n' + code)) closeChanges();
                  } },
                column !== 'right' && h('span', null, row.oldLine),
                column !== 'left' && h('span', null, row.newLine)),
                binding?.threadId && h('button', {
                  type: 'button', className: 'dshcb-add-note', title: label,
                  'aria-label': label + ' ' + location + ' ' + side, 'data-commented': Boolean(note),
                  onClick: () => beginNote({ id, origin, revision, path, line, before, code }),
                }, glyph(note ? 'comment' : 'plus', 13))),
              h('code', null, row.line)),
            note && !notesOpen && reviewNote(note));
        };
        const renderRow = row => {
          if (row.kind === 'hunk') {
            const folded = options.folded.has(row.index);
            return h('button', {
              key: row.index, type: 'button', className: 'dshcb-hunk', 'aria-expanded': !folded,
              title: t(folded ? 'expandHunk' : 'collapseHunk'), onClick: () => toggleHunk(row.index),
            }, glyph('chevron', 12), h('code', null, row.line));
          }
          if (row.kind === 'meta') {
            return h('div', { key: row.index, 'data-kind': 'meta', className: 'dshcb-line' }, h('code', null, row.line));
          }
          if (!splitDiff) return lineCell(row);
          return h('div', { key: row.index, className: 'dshcb-diff-pair' },
            lineCell(row.left, 'left'), lineCell(row.right, 'right'));
        };
        const visible = rows.slice(0, options.limit).filter(row => row.kind === 'hunk' || !options.folded.has(row.hunk));
        const control = (key, icon, onClick, pressed) => button(null, {
          icon, className: 'dshcb-ghost', title: t(key), 'aria-label': t(key), 'aria-pressed': pressed, onClick,
        });
        return h('div', { className: 'dshcb-diff', 'data-wrap': wrapDiff, 'data-split': splitDiff },
          h('div', { className: 'dshcb-code-head' },
            h('span', { className: 'dshcb-line-stats' }, '+' + added + '  −' + removed),
            control(marked ? 'unmarkViewed' : 'markViewed', 'check', toggleViewed, marked),
            control('wrapDiff', 'wrap', () => {
              setWrapDiff(!wrapDiff);
              savePreference('wrapDiff', !wrapDiff);
            }, wrapDiff),
            control(splitDiff ? 'unifiedDiff' : 'splitDiff', 'columns', () => {
              setSplitDiff(!splitDiff);
              savePreference('splitDiff', !splitDiff);
            }, splitDiff),
            files && origin === 'recentPatch' && control('openSource', 'file', () => openProject({ path })),
            h(CopyButton, { text: patch, t, label: 'copyCode' })),
          h('div', { className: 'dshcb-patch', tabIndex: 0 },
            h('div', { className: 'dshcb-diff-body' }, (splitDiff ? pairedRows(visible) : visible).map(renderRow)),
            rows.length > options.limit && button(t('loadMore'), {
              className: 'dshcb-ghost', children: h('span', null, fill(t('diffLimit'), { count: options.limit, total: rows.length })),
              onClick: () => change({ limit: options.limit + 500 }),
            })));
      }

      function reviewControls() {
        const form = changesState.reviewForm;
        const sending = isBusy('review');
        const blocked = busy || controlBusy || streamError || sending || Boolean(changesState.actionBusy);
        if (!form) return h('div', { className: 'dshcb-actions' },
          notesButton(),
          availableCommands().includes('review') && binding?.threadId && button(t('commandReview'), {
            icon: 'spark', disabled: blocked, onClick: () => chooseReviewTarget('work'),
          }),
          button(t('close'), { className: 'dshcb-ghost', onClick: closeChanges }));
        const branch = form.kind === 'branch';
        const work = form.kind === 'work';
        const ref = form.value.trim();
        const valid = work || (branch ? Boolean(ref) && !/^[-.]|[\s~^:?*\[\\]|\.\.|@\{/u.test(ref)
          : /^[0-9a-f]{4,64}$/iu.test(ref));
        const start = () => { if (!blocked && valid) void startReview(form); };
        return h('div', { className: 'dshcb-review-form' },
          h('span', { className: 'dshcb-select-wrap' },
            h('select', {
              className: 'dshcb-select', 'aria-label': t('reviewTarget'), autoFocus: true,
              disabled: sending, value: form.kind, onChange: e => chooseReviewTarget(e.target.value),
            }, h('option', { value: 'work' }, t('reviewWork')),
            h('option', { value: 'branch' }, t('reviewBase')),
            h('option', { value: 'sha' }, t('reviewCommit')))),
          !work && h('input', {
            key: form.kind, className: 'dshcb-input', value: form.value, autoComplete: 'off', spellCheck: false,
            list: branch ? 'dshcb-review-branches' : undefined, maxLength: branch ? 200 : 64,
            'aria-label': t(branch ? 'reviewRef' : 'reviewSha'), placeholder: t(branch ? 'reviewRef' : 'reviewSha'),
            'aria-invalid': Boolean(ref && !valid), disabled: sending, autoFocus: true,
            onChange: e => setReviewForm({ ...form, error: null, value: e.target.value }),
          }),
          branch && h('datalist', { id: 'dshcb-review-branches' }, form.branches?.map(b =>
            h('option', { value: b.name, key: b.name }))),
          ref && !valid && h('p', { className: 'dshcb-note', role: 'status' }, t('reviewInvalid')),
          form.error && h('div', { className: 'dshcb-error', role: 'alert' }, errorText(t, form.error)),
          !nativeMode && h('p', { className: 'dshcb-note' },
            (branch ? t('reviewRange') + ' ' : '') + t(work ? 'reviewDesktop' : 'reviewSelected')),
          h('div', { className: 'dshcb-actions' },
            button(t('cancel'), { className: 'dshcb-ghost', disabled: sending, onClick: () => setReviewForm(null) }),
            button(t('reviewStart'), { icon: 'spark', disabled: blocked || !valid, onClick: start }, true, true)));
      }

      function changesOverlay() {
        const status = changesState.status;
        const groups = changesGroups();
        const filter = changesState.filter || '';
        const query = filter.trim().toLowerCase();
        const setFilter = value => setChangesState(current => ({ ...current, filter: value }));
        if (query) {
          for (const group of groups) group.entries = group.entries.filter(e => e.path.toLowerCase().includes(query));
        }
        const paths = groups.flatMap(group => group.entries.map(({ path }) =>
          ({ path, staged: group.staged, untracked: group.key === 'untracked' })));
        const go = entry => { if (entry) void selectChange(entry.path, entry.staged, entry.untracked); };
        const ahead = Number(status?.ahead) || 0;
        const behind = Number(status?.behind) || 0;
        const error = changesState.error ? errorText(t, changesState.error) : '';
        const selected = changesState.selected;
        const position = selected ? paths.findIndex(entry =>
          entry.path === selected.path && gitOrigin(entry) === gitOrigin(selected)) : -1;
        const move = (step, label) => button(null, {
          key: label, icon: 'chevron', 'aria-label': t(label), title: t(label),
          className: 'dshcb-ghost' + (step < 0 ? ' dshcb-previous' : ''),
          disabled: !paths[position + step] || Boolean(changesState.actionBusy),
          onClick: () => go(paths[position + step]),
        });
        return h('div', {
          className: 'dshcb-overlay dshcb-review-pane', role: 'dialog', 'aria-label': t('changesTitle'),
          onClick: event => { if (event.target === event.currentTarget) closeChanges(); },
        },
        h('div', { className: 'dshcb-drawer', ref: changesDrawer },
          h('div', { className: 'dshcb-drawer-head' },
            files && button(null, { className: 'dshcb-ghost', icon: 'folder', title: t('fileTree'),
              'aria-label': t('fileTree'), onClick: () => openProject() }),
            h('strong', null, t('changesTitle')),
            status && h('span', { className: 'dshcb-changes-chip' },
              glyph('branch', 12),
              h('strong', null, typeof status.branch === 'string' && status.branch ? status.branch : '\u2014'),
              ahead > 0 && h('span', null, fill(t('changesAhead'), { count: ahead })),
              behind > 0 && h('span', null, fill(t('changesBehind'), { count: behind }))),
            button(null, {
              className: 'dshcb-ghost', icon: 'refresh', title: t('changesRefresh'),
              'aria-label': t('changesRefresh'), disabled: changesState.loading,
              onClick: () => void refreshChanges(),
            }),
            button(null, {
              className: 'dshcb-ghost', icon: 'close', 'aria-label': t('close'),
              onClick: () => closeChanges(),
            })),
          h('div', { className: 'dshcb-drawer-scroll' },
            changesState.loading && !status
              && h('p', { className: 'dshcb-note' }, t('loading')),
            !changesState.loading && !status
              && h('p', { className: 'dshcb-note', role: 'alert' }, t('changesLoadFailed')),
            error && h('div', { className: 'dshcb-error', role: 'alert' }, error),
            status && changeCount === 0 && h('p', { className: 'dshcb-note' }, t('changesEmpty')),
            status && changeCount > 0 && h('div', { className: 'dshcb-drawer-actions' },
              (changeCount > 1 || filter) && h('input', {
                type: 'search', className: 'dshcb-input', placeholder: t('filterChanges'), 'aria-label': t('filterChanges'),
                value: filter, spellCheck: false, onChange: e => setFilter(e.target.value),
                onKeyDown: e => {
                  if (e.nativeEvent?.isComposing || e.keyCode === 229) return;
                  if (e.key === 'Enter') { e.preventDefault(); go(paths[0]); }
                  if (e.key === 'Escape' && filter) { e.preventDefault(); e.stopPropagation(); setFilter(''); }
                },
              }),
              button(t('changesStageAll'), {
                className: 'dshcb-ghost', disabled: Boolean(changesState.actionBusy),
                onClick: () => void changesAction('stageAll'),
              }),
              button(t('changesUnstageAll'), {
                className: 'dshcb-ghost', disabled: Boolean(changesState.actionBusy),
                onClick: () => void changesAction('unstageAll'),
              })),
            status && changeCount > 0 && !paths.length && h('p', { className: 'dshcb-note' }, t('noChangesMatch')),
            paths.length > 0 && h('div', { className: 'dshcb-change-list', 'data-preview': Boolean(selected) },
              groups.map(group => (group.entries.length === 0 ? null : h('div', {
                key: group.key, className: 'dshcb-changes-group',
              },
              h('div', { className: 'dshcb-changes-head' }, group.title + ' (' + group.entries.length + ')'),
              group.entries.map(entry => changeRow(entry, group)))))),
            !selected && paths.length > 0
              && h('p', { className: 'dshcb-setting-help' }, t('changesSelect')),
            selected && h('div', null,
              h('div', { className: 'dshcb-change-title' },
                h('strong', { title: selected.path }, t(gitOrigin(selected)) + ' · ' + selected.path),
                position >= 0 && paths.length > 1 && [
                  h('span', { key: 'index' }, (position + 1) + ' / ' + paths.length),
                  move(-1, 'previousChange'), move(1, 'nextChange'),
                ]),
              changeActions(),
              changesState.diffLoading && h('p', { className: 'dshcb-note' }, t('loading')),
              changesState.diffError
                && h('div', { className: 'dshcb-error', role: 'alert' }, changesState.diffError.code === 'invalid_text'
                  ? t('previewBinary') : errorText(t, changesState.diffError)),
              changesState.diff && (typeof changesState.diff.patch === 'string' && changesState.diff.patch
                ? patchView(selected.path, gitDocument, gitOrigin(selected))
                : h('p', { className: 'dshcb-note' }, t('changesDiffEmpty'))),
              changesState.diff?.truncated === true
                && h('p', { className: 'dshcb-note' }, t('changesTruncated')))),
          reviewControls()));
      }

      function worktreesOverlay() {
        const state = worktreeState;
        const list = worktreeList;
        const branches = Array.isArray(state.branches) ? state.branches : [];
        const name = String(state.name ?? '');
        const nameValid = WORKTREE_NAME.test(name.trim());
        const error = state.error ? errorText(t, state.error) : '';
        return h('div', {
          className: 'dshcb-overlay dshcb-overlay-center', role: 'dialog', 'aria-modal': 'true',
          'aria-label': t('worktreesTitle'),
          onClick: event => { if (event.target === event.currentTarget) closeWorktrees(); },
        },
        h('div', { className: 'dshcb-modal dshcb-worktrees-modal', ref: worktreesModal },
          h('div', { className: 'dshcb-modal-head' },
            h('strong', null, t('worktreesTitle')),
            button(null, {
              className: 'dshcb-ghost', icon: 'refresh', title: t('worktreesRefresh'),
              'aria-label': t('worktreesRefresh'), disabled: state.loading || state.branchesLoading,
              onClick: () => {
                void refreshWorktrees();
                void loadWorktreeBranches();
              },
            }),
            button(null, {
              className: 'dshcb-ghost', icon: 'close', 'aria-label': t('close'),
              onClick: () => closeWorktrees(),
            })),
          error && h('div', { className: 'dshcb-error', role: 'alert' }, error),
          h('div', { className: 'dshcb-setting-text' },
            h('span', { className: 'dshcb-setting-label' }, t('worktreeCreate')),
            h('span', { className: 'dshcb-setting-help' }, t('worktreeNameHint'))),
          h('div', { className: 'dshcb-actions' },
            h('input', {
              className: 'dshcb-input', value: name, maxLength: 41,
              placeholder: t('worktreeName'), 'aria-label': t('worktreeName'),
              onChange: event => setWorktreeState(current => ({ ...current, name: event.target.value })),
            }),
            button(t('worktreeCreate'), {
              disabled: state.creating || !nameValid,
              onClick: () => void createWorktree(),
            }, true)),
          name && !nameValid && h('span', { className: 'dshcb-setting-help', 'data-tone': 'error' }, t('worktreeNameInvalid')),
          (branches.length > 0 || state.branchesLoading) && h('div', { className: 'dshcb-worktree-meta' },
            h('span', { className: 'dshcb-setting-label' }, t('worktreeBranches')),
            state.branchesLoading && h('span', null, t('loading')),
            ...branches.slice(0, 12).map(branch => h('span', {
              key: 'branch-' + branch.name, className: 'dshcb-badge',
            }, branch.name + (branch.current === true ? ' \u00b7 ' + t('worktreeBranchCurrent') : '')))),
          h('div', { className: 'dshcb-drawer-scroll' },
            state.loading && list.length === 0 && h('p', { className: 'dshcb-note' }, t('loading')),
            !state.loading && list.length === 0 && h('p', { className: 'dshcb-note' }, t('worktreeEmpty')),
            list.map(entry => h('div', {
              key: 'worktree-' + entry.path, className: 'dshcb-worktree-row',
              'data-current': entry.current === true ? 'true' : 'false',
            },
            h('div', { className: 'dshcb-worktree-path', title: entry.path }, entry.path),
            h('div', { className: 'dshcb-worktree-meta' },
              typeof entry.branch === 'string' && entry.branch
                && h('span', null, glyph('branch', 11), ' ' + entry.branch),
              typeof entry.head === 'string' && entry.head
                && h('span', null, t('worktreeHead') + ' ' + entry.head.slice(0, 7)),
              entry.current === true && h('span', { className: 'dshcb-badge' }, t('worktreeCurrent'))),
            entry.current !== true && button(t('worktreeRemove'), {
              className: 'dshcb-ghost', icon: 'trash',
              disabled: state.removing === entry.path,
              onClick: () => askRemoveWorktree(entry),
            })))),
          h('div', { className: 'dshcb-actions' },
            button(t('close'), { className: 'dshcb-ghost', onClick: () => closeWorktrees() }))));
      }

      function inputQuestion(question) {
        const id = String(question.id);
        const options = Array.isArray(question.options)
          ? question.options.filter(option => option && typeof option.label === 'string') : [];
        const selected = inputAnswers[id];
        const isOther = question.isOther === true;
        const otherValue = String(inputOther[id] ?? '');
        return h('div', { key: 'input-' + id, className: 'dshcb-input-question' },
          typeof question.header === 'string' && question.header
            && h('div', { className: 'dshcb-input-header' }, question.header),
          h('div', { className: 'dshcb-input-question-text' },
            typeof question.question === 'string' ? question.question : ''),
          options.length > 0
            ? h('div', {
              className: 'dshcb-input-options', role: 'radiogroup',
              'aria-label': typeof question.header === 'string' && question.header
                ? question.header : t('inputRequestTitle'),
            },
            options.map((option, index) => h('label', {
              key: 'option-' + id + '-' + index, className: 'dshcb-input-option',
              'data-selected': selected === option.label ? 'true' : 'false',
            },
            h('input', {
              type: 'radio', name: 'input-' + id, value: option.label,
              checked: selected === option.label,
              onChange: () => setInputAnswer(id, option.label),
            }),
            h('span', null, option.label,
              typeof option.description === 'string' && option.description
                && h('small', null, option.description)))),
            isOther && h('label', {
              key: 'option-other-' + id, className: 'dshcb-input-option',
              'data-selected': selected === INPUT_OTHER ? 'true' : 'false',
            },
            h('input', {
              type: 'radio', name: 'input-' + id, value: INPUT_OTHER,
              checked: selected === INPUT_OTHER,
              onChange: () => setInputAnswer(id, INPUT_OTHER),
            }),
            h('span', null, t('inputOther'),
              selected === INPUT_OTHER && h('small', null,
                h('input', {
                  className: 'dshcb-input', type: question.isSecret === true ? 'password' : 'text',
                  value: otherValue, maxLength: 4000, placeholder: t('inputAnswer'),
                  onChange: event => setInputOther(current => ({ ...current, [id]: event.target.value })),
                })))))
            : h('input', {
              className: 'dshcb-input',
              type: question.isSecret === true ? 'password' : 'text',
              value: typeof selected === 'string' ? selected : '',
              maxLength: 4000,
              placeholder: question.isSecret === true ? t('inputSecret') : t('inputAnswer'),
              onChange: event => setInputAnswer(id, event.target.value),
            }));
      }

      function inputOverlay() {
        if (!inputRequest) return null;
        const toolInput = inputRequest.type !== 'mcpElicitation';
        const server = typeof inputRequest.serverName === 'string' ? inputRequest.serverName : '';
        return h('div', {
          className: 'dshcb-overlay dshcb-overlay-center dshcb-input-overlay', role: 'dialog',
          'aria-modal': 'true',
          'aria-label': toolInput ? t('inputRequestTitle') : t('mcpElicitationTitle'),
        },
        h('div', { className: 'dshcb-modal', ref: inputModal },
          h('div', { className: 'dshcb-modal-head' },
            h('strong', null, toolInput ? t('inputRequestTitle') : t('mcpElicitationTitle')),
            !toolInput && h('span', { className: 'dshcb-badge' }, server || 'MCP')),
          toolInput
            ? h('div', null,
              h('p', { className: 'dshcb-setting-help' }, t('inputRequestHelp')),
              inputQuestions.map(question => inputQuestion(question)),
              inputError && h('div', { className: 'dshcb-error', role: 'alert' }, inputError),
              h('div', { className: 'dshcb-actions' },
                button(t('inputSubmit'), {
                  disabled: inputSubmitting,
                  onClick: () => void submitInputRequest(),
                }, true, true),
                button(t('cancel'), {
                  className: 'dshcb-ghost', disabled: inputSubmitting,
                  onClick: () => void cancelInputRequest(),
                })))
            : h('div', null,
              h('p', { className: 'dshcb-setting-help' },
                fill(t('mcpElicitationHelp'), { server: server || 'MCP' })),
              inputError && h('div', { className: 'dshcb-error', role: 'alert' }, inputError),
              h('div', { className: 'dshcb-actions' },
                button(t('mcpAccept'), {
                  disabled: inputSubmitting, onClick: () => void answerMcp('accept'),
                }, true, true),
                button(t('mcpDecline'), {
                  className: 'dshcb-ghost', disabled: inputSubmitting, onClick: () => void answerMcp('decline'),
                }),
                button(t('cancel'), {
                  className: 'dshcb-ghost', disabled: inputSubmitting, onClick: () => void answerMcp('cancel'),
                })))));
      }

      function confirmOverlay() {
        if (!confirm) return null;
        const kind = confirm.kind;
        const title = kind === 'forgetWorkspace' ? t('removeWorkspaceConfirm')
          : kind === 'sandbox' ? t('dangerConfirmTitle')
            : kind === 'autoApprove' ? t('autoApproveConfirmTitle')
              : kind === 'revert' ? t('revertTitle')
                : kind === 'removeWorktree' ? t('worktreeRemoveTitle')
                  : kind === 'connectWorktree' ? t('worktreeConnectTitle') : t('deleteTitle');
        const body = kind === 'forgetWorkspace'
          ? fill(t('removeWorkspaceBody'), {
            workspace: workspaceBasename(confirm.entry?.workspace),
            alias: confirm.entry?.alias ?? '',
          })
          : kind === 'sandbox' ? t('dangerConfirmBody')
            : kind === 'autoApprove' ? t('autoApproveConfirmBody')
              : kind === 'revert' ? fill(t('revertBody'), { path: confirm.entry?.path ?? '' })
                : kind === 'removeWorktree' ? fill(t('worktreeRemoveBody'), { path: confirm.entry?.path ?? '' })
                  : kind === 'connectWorktree' ? fill(t('worktreeConnectBody'), { path: confirm.entry?.path ?? '' })
                    : t('deleteBody');
        const confirmLabel = kind === 'forgetWorkspace' ? t('removeWorkspace')
          : kind === 'sandbox' ? t('confirm')
            : kind === 'autoApprove' ? t('autoApproveEnable')
              : kind === 'revert' ? t('revertConfirm')
                : kind === 'removeWorktree' ? t('worktreeRemoveConfirm')
                  : kind === 'connectWorktree' ? t('worktreeConnectAction') : t('deleteConfirm');
        return h('div', {
          className: 'dshcb-overlay dshcb-overlay-center dshcb-confirm-overlay', role: 'dialog',
          'aria-modal': 'true', 'aria-label': title,
        },
        h('div', { className: 'dshcb-modal', 'data-kind': kind },
          h('div', { className: 'dshcb-modal-head' },
            h('strong', null, title),
            button(null, {
              className: 'dshcb-ghost', icon: 'close', 'aria-label': t('cancel'),
              onClick: () => setConfirm(null),
            })),
          h('p', null, body),
          h('div', { className: 'dshcb-actions' },
            button(confirmLabel, {
              disabled: isBusy('prefs') || (kind === 'forgetWorkspace' && workspaceBusy !== null),
              onClick: () => void confirmAction(),
            }, true, true),
            button(t('cancel'), { className: 'dshcb-ghost', onClick: () => setConfirm(null) }))));
      }

      function mcpTone(status) {
        const value = String(status ?? '').toLowerCase();
        if (value === 'ready' || value === 'connected' || value === 'running') return 'ready';
        if (value === 'error' || value === 'failed') return 'error';
        return 'idle';
      }

      function mcpStatusText(status) {
        const tone = mcpTone(status);
        if (tone === 'ready') return t('mcpReady');
        if (tone === 'error') return t('mcpError');
        return t('mcpDisconnected');
      }

      function mcpRow(server, index) {
        const name = typeof server?.name === 'string' && server.name ? server.name : '\u2014';
        const tools = Number.isFinite(server?.toolCount) ? server.toolCount : null;
        return h('div', {
          key: name + '\u0000' + index, className: 'dshcb-mcp-row',
        },
        h('span', { className: 'dshcb-mcp-status', 'data-status': mcpTone(server?.runtimeStatus), 'aria-hidden': true }),
        h('span', { className: 'dshcb-mcp-name' }, name),
        h('span', { className: 'dshcb-mcp-state' }, mcpStatusText(server?.runtimeStatus)),
        tools !== null && h('span', { className: 'dshcb-mcp-meta' }, fill(t('mcpTools'), { count: tools })),
        server?.authStatus && h('span', { className: 'dshcb-mcp-auth' }, fill(t('mcpAuth'), { status: server.authStatus })));
      }

      function mcpSection() {
        const servers = Array.isArray(mcpServers) ? mcpServers : null;
        const failed = Boolean(mcpState?.failed);
        return h('div', { className: 'dshcb-drawer-section' },
          h('div', { className: 'dshcb-drawer-section-head' },
            h('strong', null, t('mcpServers')),
            button(null, {
              className: 'dshcb-ghost', icon: 'refresh', 'aria-label': t('mcpRefresh'), title: t('mcpRefresh'),
              disabled: isBusy('mcp') || controlBusy,
              onClick: () => void loadMcp(),
            })),
          mcpLoading && h('div', { className: 'dshcb-mcp-empty' }, t('mcpLoading')),
          !mcpLoading && failed && h('div', { className: 'dshcb-mcp-empty', 'data-tone': 'error' }, t('mcpFailed')),
          !mcpLoading && !failed && servers === null && h('div', { className: 'dshcb-mcp-empty' }, t('mcpNotLoaded')),
          !mcpLoading && !failed && servers !== null && !servers.length
            && h('div', { className: 'dshcb-mcp-empty' }, t('mcpEmpty')),
          !mcpLoading && !failed && servers !== null
            && servers.map((server, index) => mcpRow(server, index)));
      }

      function lightboxOverlay() {
        if (!lightbox) return null;
        const close = event => {
          event?.stopPropagation?.();
          setLightbox(null);
        };
        return h('div', {
          className: 'dshcb-lightbox', role: 'dialog', 'aria-label': t('image'),
          onClick: () => setLightbox(null),
        },
        h('button', {
          type: 'button', className: 'dshcb-lightbox-close', title: t('close'), 'aria-label': t('close'),
          onClick: close,
        }, '\u00d7'),
        h('img', {
          className: 'dshcb-lightbox-image', src: lightbox, alt: t('image'),
          onClick: event => event?.stopPropagation?.(),
        }));
      }

      function threadMenuPopover(entry) {
        const active = entry.id === binding?.threadId;
        return h('div', { className: 'dshcb-thread-menu', role: 'menu' },
          button(t('rename'), { className: 'dshcb-menu-item', icon: 'edit', onClick: () => beginRename(entry) }),
          button(t('forkThread'), { className: 'dshcb-menu-item', icon: 'fork', onClick: () => void forkThread(entry) }),
          // The host rejects archiving the conversation that is currently open.
          !active && button(t(entry.archived ? 'unarchiveThread' : 'archiveThread'), {
            className: 'dshcb-menu-item', icon: 'archive', onClick: () => void toggleArchive(entry),
          }),
          !active && button(t('deleteThread'), {
            className: 'dshcb-menu-item', icon: 'trash', 'data-danger': 'true', onClick: () => askDelete(entry),
          }));
      }

      function threadRow(entry) {
        const active = entry.id === binding?.threadId;
        const menu = threadMenu?.id === entry.id ? threadMenu : null;
        const renaming = menu?.mode === 'rename';
        return h('div', {
          key: entry.id, className: 'dshcb-thread-row',
          'data-active': active ? 'true' : 'false', 'data-menu': menu ? 'true' : 'false',
        },
        h('div', { className: 'dshcb-thread-row-head' },
        renaming
          ? h('div', { className: 'dshcb-thread-rename' },
            h('input', {
              className: 'dshcb-input dshcb-thread-rename-input', value: menu.value ?? '',
              maxLength: 120, placeholder: t('renamePrompt'), autoFocus: true,
              onChange: event => setThreadMenu(current => (current && current.id === entry.id
                ? { ...current, value: event.target.value } : current)),
              onKeyDown: event => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void submitRename();
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  setThreadMenu(null);
                }
              },
            }),
            button(t('save'), {
              disabled: !String(menu.value ?? '').trim() || isBusy('rename'),
              onClick: () => void submitRename(),
            }, true),
            button(t('cancel'), { className: 'dshcb-ghost', onClick: () => setThreadMenu(null) }))
          : h('button', {
            type: 'button', className: 'dshcb-thread', 'data-active': active,
            disabled: controlBusy || busy,
            onClick: () => void resume(entry.id),
          },
          h('span', { className: 'dshcb-thread-name' },
            entry.name || entry.preview || entry.id,
            entry.archived && h('span', { className: 'dshcb-thread-badge' }, t('archived'))),
          h('span', { className: 'dshcb-thread-meta' },
            [entry.model, entry.updatedAt ? relativeTime(entry.updatedAt) : null].filter(Boolean).join(' \u00b7 '))),
        !renaming && h('button', {
          type: 'button', className: 'dshcb-btn dshcb-ghost dshcb-thread-more',
          'aria-label': t('moreActions'), title: t('moreActions'),
          disabled: controlBusy || busy,
          onClick: () => {
            if (menu) setThreadMenu(null);
            else openThreadMenu(entry);
          },
        }, '\u22ef')),
        menu?.mode === 'menu' && threadMenuPopover(entry));
      }

      function drawerOverlay() {
        const head = h('div', { className: 'dshcb-drawer-head' },
          h('strong', null, t('history')),
          h('input', {
            className: 'dshcb-input', value: historySearch, placeholder: t('searchHistory'),
            onChange: event => setHistorySearch(event.target.value),
            onKeyDown: event => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              void openHistory();
            },
          }),
          button(null, {
            className: 'dshcb-ghost', icon: 'close', 'aria-label': t('close'),
            onClick: () => setDrawer(null),
          }));
        const threads = Array.isArray(drawer.threads) ? drawer.threads : [];
        return h('div', { className: 'dshcb-overlay', role: 'dialog', 'aria-label': t('history') },
          h('div', { className: 'dshcb-drawer' },
            head,
            h('div', { className: 'dshcb-drawer-scroll' },
              drawer.loading && h('p', { className: 'dshcb-note' }, t('loading')),
              !drawer.loading && !threads.length && h('p', { className: 'dshcb-note' }, t('noHistory')),
              threads.map(thread => threadRow(thread))),
            h('div', { className: 'dshcb-drawer-sep' }),
            mcpSection()));
      }

      const welcome = connected && !busy && !feedItems.length && !historyLoading && !review && !plan;
      return h('section', { className: 'dshcb', ref: root, 'data-nav': nav, 'data-mobile': mobileNav,
        'data-review': changesOpen || Boolean(project), 'data-connected': connected },
        h('style', null, styles),
        connected && mobileNav && h('div', { className: 'dshcb-nav-shade', onClick: () => setMobileNav(false) }),
        connected && sidebar(),
        h('div', { className: 'dshcb-main', 'data-welcome': welcome },
        header(),
        (reconnecting || reconnectFailed) && reconnectBanner(),
        connected && findText !== null && findBar(),
        body(),
        footer()),
        quick !== null && commandMenu(),
        statusOpen && statusOverlay(),
        drawer && drawerOverlay(),
        lightbox && lightboxOverlay(),
        workspaceOpen && workspaceOverlay(),
        browse && browseOverlay(),
        confirm && confirmOverlay(),
        changesOpen && changesOverlay(),
        project && projectOverlay(),
        worktreesOpen && worktreesOverlay(),
        settingsOpen && settingsOverlay(),
        notesOpen && notes.length > 0 && notesOverlay(),
        inputRequest && inputOverlay());

    }
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => live.dispose);
        ctx.effect(() => ctx.locale.register(panelId, { en, zh }));
        const t = ctx.locale.bind(panelId);
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: panelId, locale: panelId,
        }, () => h(Panel, { t })));
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: panelId, order: 25, locale: panelId,
          label: () => t('panel'),
        }, BrandMark));
      },
    };
  },
});
