window.__ModuleLoader__.load({
  id: 'dsh-codex-bridge',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useLayoutEffect, useRef, useState } = React;
    const panelId = 'dsh-codex-bridge';
    const route = 'api/dsh-codex-bridge/';
    const en = {
      panel: 'Codex', cloud: 'SSH host', workspace: 'Local workspace', connect: 'Connect',
      newThread: 'New conversation', newChat: 'New chat', disconnect: 'Disconnect', disconnected: 'Disconnected',
      connecting: 'Connecting', connected: 'Connected', loading: 'Loading…',
      setup: 'Connect to Codex', setupHelp: 'Choose a host from your OpenSSH configuration and a project folder on this computer.',
      empty: 'Start with the project',
      emptyHelp: 'Ask Codex to inspect the project or propose a command to run on this computer.',
      placeholder: 'Message Codex', send: 'Send', stop: 'Stop turn', you: 'You',
      run: 'Run on this computer', deny: 'Decline', output: 'Tool output',
      waiting: 'Awaiting approval', queued: 'Preparing', running: 'Running locally', completed: 'Completed',
      failed: 'Failed', declined: 'Declined', stopped: 'Stopped', truncated: 'Output shortened',
      stdout: 'Output', stderr: 'Errors', exit: 'Exit code',
      git: 'Git status', list: 'List files', read: 'Read file', test: 'Run tests', command: 'Run command',
      web: 'Web search', applyPatch: 'Apply patch',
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
      limitPrimary: '5h limit', limitSecondary: 'Weekly limit', noUsage: 'No usage yet',
      resume: 'Open conversation', currentConversation: 'Current conversation', started: 'started', youSuffix: '',
      composerHint: 'Enter to send · Shift+Enter for a new line',
      suggestInspect: 'Inspect this project', suggestExplain: 'Explain the code structure', suggestTests: 'Run the tests',
    };
    const zh = {
      panel: 'Codex', cloud: 'SSH 主机', workspace: '本地工作区', connect: '连接',
      newThread: '新会话', newChat: '新对话', disconnect: '断开', disconnected: '未连接', connecting: '连接中',
      connected: '已连接', loading: '正在加载…', setup: '连接 Codex',
      setupHelp: '输入 OpenSSH 配置中的主机别名，并指定本机的项目目录。',
      empty: '从当前项目开始', emptyHelp: '可以让 Codex 查看项目，或提出要在本机运行的命令。',
      placeholder: '发消息给 Codex', send: '发送', stop: '停止本轮', you: '你',
      run: '在本机运行', deny: '拒绝', output: '工具输出',
      waiting: '等待审批', queued: '准备中', running: '在本机运行', completed: '已完成',
      failed: '失败', declined: '已拒绝', stopped: '已停止', truncated: '输出已截断',
      stdout: '标准输出', stderr: '错误输出', exit: '退出码',
      git: 'Git 状态', list: '列出文件', read: '读取文件', test: '运行测试', command: '运行命令',
      web: '联网搜索', applyPatch: '应用补丁',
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
      limitPrimary: '5 小时额度', limitSecondary: '本周额度', noUsage: '暂无用量',
      resume: '打开会话', currentConversation: '当前会话', started: '开始于', youSuffix: '',
      composerHint: 'Enter 发送 · Shift+Enter 换行',
      suggestInspect: '看看项目结构', suggestExplain: '讲解代码结构', suggestTests: '跑一下测试',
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
      '.dshcb-logo{flex:none;width:34px;height:34px;border-radius:11px;display:grid;place-items:center;color:var(--cb-accent-ink);background:linear-gradient(145deg,var(--cb-accent-fill),color-mix(in srgb,var(--cb-accent-fill) 60%,#000));box-shadow:0 4px 14px color-mix(in srgb,var(--cb-accent-fill) 32%,transparent),inset 0 1px 0 rgba(255,255,255,.22);}',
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
      '.dshcb-empty-glyph{width:56px;height:56px;border-radius:17px;display:grid;place-items:center;color:var(--cb-accent);background:linear-gradient(160deg,var(--cb-soft),color-mix(in srgb,var(--dsw-alias-label-primary) 3%,transparent));border:1px solid color-mix(in srgb,var(--cb-accent) 22%,transparent);box-shadow:0 12px 30px color-mix(in srgb,var(--cb-accent-fill) 20%,transparent);}',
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
      '.dshcb-compose-box{display:flex;flex-direction:column;gap:2px;border:1px solid var(--cb-line-strong);border-radius:16px;padding:10px 12px 9px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,transparent);transition:border-color .15s ease,box-shadow .15s ease,background .15s ease;}',
      '.dshcb-compose-box:focus-within{border-color:color-mix(in srgb,var(--cb-accent) 55%,transparent);box-shadow:0 0 0 3px color-mix(in srgb,var(--cb-accent) 14%,transparent);background:transparent;}',
      '.dshcb-compose-box .dshcb-text{min-height:56px;max-height:220px;resize:none;padding:2px 2px 6px;border:0;background:transparent;box-shadow:none;line-height:1.55;font-size:14px;}',
      '.dshcb-compose-box .dshcb-text:focus{box-shadow:none;}',
      '.dshcb-compose-bar{display:flex;align-items:center;gap:8px;}',
      '.dshcb-kbd-hint{flex:1;font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.dshcb-send-btn{min-width:78px;}',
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
      '@media(max-width:560px){.dshcb-head,.dshcb-toolbar,.dshcb-footer{padding-inline:14px}.dshcb-flow{padding:16px 14px 20px}.dshcb-card{margin:8px auto;padding:18px}.dshcb-meta{gap:5px}.dshcb-brand{gap:9px}.dshcb-logo{width:30px;height:30px}.dshcb-sub{max-width:42vw}.dshcb-compose-bar .dshcb-kbd-hint{display:none}.dshcb-status{font-size:10.5px}}',
    ].join('\n');

    const terminalGlyph = 'M4.5 8h12a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2h-12a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Zm1.5 4 2.5 2.5L6 17m5.5 0H15M16 4a6 6 0 0 1 5 5m-5-2a3 3 0 0 1 2 2';
    const iconPaths = {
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
    };
    const toolIcons = {
      local_git_status: 'git', local_list_files: 'file', local_read_file: 'file',
      local_run_tests: 'terminal', local_run_command: 'terminal', native_command: 'terminal',
      native_file_change: 'edit', web_search: 'globe', apply_patch: 'edit',
    };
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

    function meter(label, percent) {
      const value = Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : null;
      const tone = value === null ? undefined : value >= 90 ? 'high' : value >= 70 ? 'warn' : undefined;
      return h('span', { className: 'dshcb-meter', title: label },
        h('span', null, label),
        h('span', { className: 'dshcb-meter-track', 'aria-hidden': true },
          h('span', { className: 'dshcb-meter-fill', 'data-tone': tone, style: { width: (value ?? 0) + '%' } })),
        h('span', { className: 'dshcb-meter-value' }, value === null ? '\u2014' : value + '%'));
    }

    function errorText(t, error) {
      if (!error) return '';
      const code = error.code;
      if (typeof code === 'string' && Object.hasOwn(en, code) && code !== 'operation_failed') return t(code);
      return error.detail || t('operation_failed');
    }

    function parseToolOutput(output) {
      if (!output) return null;
      try { return JSON.parse(output); } catch { return null; }
    }

    function formatCount(value) {
      if (!Number.isFinite(value)) return '—';
      if (value >= 1_000_000) return (value / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
      if (value >= 1_000) return (value / 1_000).toFixed(1).replace(/\.0$/, '') + 'k';
      return String(value);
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

    function ToolRow({ item, t, disabled, act }) {
      const titleKey = item.name === 'native_file_change' ? changeNames[item.changeAction] : toolNames[item.name];
      const title = titleKey ? t(titleKey) : item.name;
      const isCommand = item.name === 'local_run_command' || item.name === 'native_command';
      const result = parseToolOutput(item.output);
      let status = statusKeys[item.status] || 'failed';
      if (result?.timedOut === true) status = 'commandTimedOut';
      else if (result?.aborted === true) status = 'commandCanceled';
      else if (typeof result?.exitCode === 'number' && result.exitCode !== 0) status = 'failed';
      const active = item.status === 'running' || item.status === 'queued';
      return h('article', { className: 'dshcb-tool', 'data-status': item.status },
        h('div', { className: 'dshcb-tool-title' },
          h('span', { className: 'dshcb-tool-icon', 'aria-hidden': true }, glyph(toolIcons[item.name] || 'terminal', 13)),
          h('strong', null, title),
          h('span', { className: 'dshcb-tool-state' },
            h('span', { className: 'dshcb-dot', 'data-status': item.status, 'aria-hidden': true }),
            t(status)),
          active && h('span', { className: 'dshcb-dots', 'aria-hidden': true }, h('i'), h('i'), h('i'))),
        isCommand && item.workdir && h('div', { className: 'dshcb-tool-label' }, t('workdir')),
        (item.workdir || item.path) && h('div', { className: 'dshcb-tool-path' }, item.workdir || item.path),
        Number.isInteger(item.timeoutSeconds) && h('div', { className: 'dshcb-tool-label' },
          Number.isFinite(result?.timeoutMs) && result.timeoutMs !== item.timeoutSeconds * 1000
            ? t('effectiveTimeLimit') + ' ' + result.timeoutMs / 1000 + ' ' + t('seconds')
            : t('timeLimit') + ' ' + item.timeoutSeconds + ' ' + t('seconds')),
        item.command && (isCommand
          ? h(React.Fragment, null, h('div', { className: 'dshcb-tool-label' }, t('commandText')),
            h('pre', { className: 'dshcb-command', tabIndex: 0, 'aria-label': t('commandText') }, item.command))
          : h('code', null, item.command)),
        item.change && ['before', 'after'].map(side => typeof item.change[side] === 'string'
          && h('section', { key: side }, h('div', { className: 'dshcb-tool-label' }, t(side)),
            h('pre', { className: 'dshcb-command', tabIndex: 0, 'aria-label': t(side) },
              item.change[side].replace(/[\p{Cf}\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/gu,
                character => '\\u{' + character.codePointAt(0).toString(16) + '}')))),
        item.status === 'approval' && h('div', { className: 'dshcb-actions' },
          button(t(item.change ? 'applyChange' : 'run'), { disabled, onClick: () => act('approve', { id: item.id, allow: true }) }, true, true),
          button(t('deny'), { className: 'dshcb-ghost', disabled, onClick: () => act('approve', { id: item.id, allow: false }) })),
        item.progress && h('pre', { className: 'dshcb-tool-label' }, item.progress),
        item.status === 'running' && item.liveOutput?.text && h(LiveOutput, { output: item.liveOutput, t }),
        item.output && h('details', { open: isCommand }, h('summary', null, t('output')),
          h(ToolOutput, { output: item.output, value: result, t })));
    }

    function MessageRow({ item, t }) {
      const user = item.kind === 'user';
      return h('div', { className: 'dshcb-message', 'data-user': user },
        h('span', { className: 'dshcb-speaker' }, t(user ? 'you' : 'panel')), item.text);
    }

    function ReasoningRow({ item, t }) {
      const running = item.status === 'running';
      const text = item.text || item.summary || '';
      if (!text) {
        if (!running) return null;
        return h('div', { className: 'dshcb-reasoning', 'data-running': true },
          h('span', { className: 'dshcb-dots', 'aria-hidden': true }, h('i'), h('i'), h('i')),
          h('span', null, t('thinking')));
      }
      return h('details', { className: 'dshcb-reasoning', open: running ? true : undefined },
        h('summary', null,
          h('span', null, running ? t('thinking') : t('reasoning')),
          running && h('span', { className: 'dshcb-dots', 'aria-hidden': true }, h('i'), h('i'), h('i'))),
        h('div', { className: 'dshcb-reasoning-body' }, text));
    }

    function PlanCard({ plan, t }) {
      const steps = Array.isArray(plan?.steps) ? plan.steps : [];
      const done = steps.filter(step => step.status === 'completed').length;
      const percent = steps.length ? Math.round((done / steps.length) * 100) : 0;
      return h('section', { className: 'dshcb-plan', 'aria-label': t('plan') },
        h('div', { className: 'dshcb-plan-head' },
          h('span', { className: 'dshcb-plan-title' }, t('plan')),
          steps.length > 0 && h('span', { className: 'dshcb-plan-count' }, done + ' / ' + steps.length)),
        steps.length > 0 && h('div', { className: 'dshcb-plan-track', 'aria-hidden': true },
          h('span', { style: { width: percent + '%' } })),
        plan?.explanation && h('p', { className: 'dshcb-plan-explain' }, plan.explanation),
        h('ol', null, steps.map((step, index) => h('li', { key: index, 'data-status': step.status },
          h('span', { className: 'dshcb-plan-mark', 'aria-hidden': true }, step.status === 'completed' ? '\u2713' : ''),
          step.step))));
    }

    function Panel({ t }) {
      const [snapshot, setSnapshot] = useState(null);
      const [alias, setAlias] = useState('');
      const [workspace, setWorkspace] = useState('');
      const [native, setNative] = useState(true);
      const [draft, setDraft] = useState('');
      const [busyActions, setBusyActions] = useState([]);
      const [error, setError] = useState(null);
      const [streamError, setStreamError] = useState(false);
      const [drawer, setDrawer] = useState(null);
      const [historySearch, setHistorySearch] = useState('');
      const seeded = useRef(false);
      const refreshedConnection = useRef(null);
      const pane = useRef(null);
      const stickToEnd = useRef(true);
      const wasConnected = useRef(false);
      const inFlight = useRef(new Set());
      const composerRef = useRef(null);

      const connected = snapshot?.status === 'connected';
      const connecting = snapshot?.status === 'connecting';
      const busy = Boolean(snapshot?.busy);
      const isBusy = key => busyActions.includes(key);
      const controlBusy = snapshot?.switching || isBusy('connect') || isBusy('disconnect') || isBusy('resume') || isBusy('new');
      const notice = streamError ? t('streamError') : errorText(t, error || snapshot?.error);
      const binding = snapshot?.binding;
      const models = snapshot?.models ?? [];
      const saved = snapshot?.settings?.connections ?? [];
      const account = snapshot?.account;
      const usage = snapshot?.usage;
      const totalUsage = usage?.total;
      const contextTokens = usage?.last?.totalTokens;
      const limits = snapshot?.rateLimits;
      const plan = snapshot?.plan;
      const currentModel = models.find(entry => entry.id === binding?.model) ?? null;
      const efforts = currentModel?.efforts ?? [];
      const contextPercent = Number.isFinite(contextTokens) && usage.contextWindow > 0
        ? Math.max(0, Math.min(100, Math.round((contextTokens / usage.contextWindow) * 100))) : null;

      useEffect(() => {
        const stream = new EventSource(route + 'events');
        stream.onmessage = event => {
          try {
            const state = JSON.parse(event.data);
            if (!seeded.current) {
              seeded.current = true;
              setAlias(state.binding?.alias || '');
              setWorkspace(state.binding?.workspace || '');
              setNative(!state.binding || state.binding.native === true);
            }
            setSnapshot(state);
            setStreamError(false);
          } catch {
            setStreamError(true);
          }
        };
        stream.onerror = () => setStreamError(true);
        return () => stream.close();
      }, []);

      const connectionId = connected ? snapshot.connectionId : null;
      const refreshing = isBusy('refresh');
      useEffect(() => {
        if (!connectionId) {
          refreshedConnection.current = null;
          setDrawer(null);
          return;
        }
        if (refreshedConnection.current === connectionId || refreshing) return;
        refreshedConnection.current = connectionId;
        void request('refresh');
        // A new connection needs fresh server data even if it has cached models.
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [connectionId, refreshing]);

      useLayoutEffect(() => {
        const view = pane.current;
        if (view && connected && (stickToEnd.current || !wasConnected.current)) {
          view.scrollTop = view.scrollHeight;
        }
        if (view && !connected && wasConnected.current) view.scrollTop = 0;
        wasConnected.current = connected;
      }, [snapshot, connected]);

      async function request(action, data = {}) {
        if (inFlight.current.has(action)) return null;
        inFlight.current.add(action);
        setBusyActions(list => list.includes(action) ? list : [...list, action]);
        setError(null);
        try {
          const response = await fetch(route + action, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
          });
          const value = await response.json().catch(() => ({ code: 'operation_failed' }));
          if (!response.ok) {
            setError(value);
            return null;
          }
          return value;
        } catch {
          setError({ code: 'operation_failed' });
          return null;
        } finally {
          inFlight.current.delete(action);
          setBusyActions(list => list.filter(entry => entry !== action));
        }
      }

      async function connect(overrides = {}) {
        const host = String(overrides.alias ?? alias).trim();
        const root = String(overrides.workspace ?? workspace).trim();
        const mode = typeof overrides.native === 'boolean' ? overrides.native : native;
        if (!host || !root) return;
        const value = await request('connect', {
          alias: host, workspace: root, native: mode, ...(overrides.fresh ? { fresh: true } : {}),
        });
        if (value) {
          setAlias(host);
          setWorkspace(root);
          setNative(mode);
          stickToEnd.current = true;
        }
      }

      async function send() {
        const text = draft.trim();
        if (!connected || busy || controlBusy || streamError || !text || isBusy('send')) return;
        stickToEnd.current = true;
        if (await request('send', { text })) setDraft(current => current.trim() === text ? '' : current);
      }

      async function openHistory() {
        setDrawer({ threads: [], loading: true });
        const term = historySearch.trim();
        const value = await request('threads', { limit: 20, ...(term ? { search: term } : {}) });
        setDrawer(current => current ? { threads: value?.threads ?? [], loading: false } : current);
      }

      async function resume(threadId) {
        if (!threadId) return;
        const value = await request('resume', { threadId });
        if (value) {
          setDrawer(null);
          stickToEnd.current = true;
        }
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

      const surfaceHint = connected && binding
        ? [binding.alias, binding.workspace].filter(Boolean).join(' \u00b7 ')
        : t('setup');

      function savedList() {
        if (!saved.length) return null;
        return h('div', { className: 'dshcb-saved' },
          h('div', { className: 'dshcb-saved-head' }, t('savedConnections')),
          saved.map(entry => h('div', {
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
          entry.native && h('span', { className: 'dshcb-badge dshcb-badge-accent', style: { marginTop: '2px' } }, t('nativeActive'))),
          button(t('connect'), { disabled: controlBusy || connecting, onClick: () => void connect(entry) }),
          button('\u00d7', {
            className: 'dshcb-ghost',
            title: t('forgetConnection'),
            'aria-label': t('forgetConnection'),
            disabled: controlBusy || connecting,
            onClick: () => void request('forget', { alias: entry.alias, workspace: entry.workspace }),
          }))));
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
        h('div', { className: 'dshcb-actions' },
          button(t(connecting ? 'connecting' : 'connect'), {
            type: 'submit',
            disabled: controlBusy || streamError || connecting || !alias.trim() || !workspace.trim(),
          }, true, true),
          binding && button(t('newThread'), {
            disabled: controlBusy || streamError || connecting || !alias.trim() || !workspace.trim(),
            onClick: () => void connect({ fresh: true }),
          })));
      }

      function header() {
        return h('header', { className: 'dshcb-head' },
          h('div', { className: 'dshcb-brand' },
            h('div', { className: 'dshcb-logo' }, h(Icon, { size: 19 })),
            h('div', { className: 'dshcb-identity' },
              h('div', { className: 'dshcb-title-row' },
                h('h1', null, t('panel')),
                connected && binding?.native && h('span', { className: 'dshcb-badge dshcb-badge-accent' }, t('nativeActive'))),
              h('span', { className: 'dshcb-sub', title: binding?.workspace || '' }, surfaceHint))),
          h('div', { className: 'dshcb-meta' },
            account?.planType && h('span', { className: 'dshcb-badge dshcb-badge-accent' }, account.planType),
            h('span', { className: 'dshcb-state', 'data-connected': connected, 'data-connecting': connecting, role: 'status' },
              t(!snapshot ? 'loading' : streamError ? 'disconnected' : snapshot.status)),
            (connected || connecting) && button(t('disconnect'), {
              className: 'dshcb-ghost',
              disabled: isBusy('disconnect') || (!connecting && controlBusy),
              onClick: () => void request('disconnect'),
            })));
      }

      function modelSelect() {
        return h('select', {
          className: 'dshcb-select', value: binding?.model ?? '', 'aria-label': t('model'),
          disabled: controlBusy || isBusy('model') || !models.length,
          onChange: event => void chooseModel(event.target.value),
        },
        !models.length && h('option', { value: binding?.model ?? '' }, binding?.model || t('noModels')),
        models.length > 0 && !binding?.model && h('option', { value: '' }, t('selectModel')),
        models.length > 0 && binding?.model && !currentModel && h('option', { value: binding.model }, binding.model),
        models.map(model => h('option', { key: model.id, value: model.id },
          model.displayName + (model.isDefault ? ' \u2605' : ''))));
      }

      function effortSelect() {
        return h('select', {
          className: 'dshcb-select', value: binding?.effort ?? '', 'aria-label': t('effort'),
          disabled: controlBusy || isBusy('model') || !efforts.length,
          onChange: event => void chooseEffort(event.target.value),
        },
        !efforts.length && h('option', { value: binding?.effort ?? '' }, binding?.effort || '\u2014'),
        efforts.map(effort => h('option', { key: effort.id, value: effort.id }, effort.id)));
      }

      function toolbar() {
        const contextLabel = Number.isFinite(contextTokens)
          ? t('context') + ' ' + (contextPercent !== null ? contextPercent + '%' : formatCount(contextTokens))
          : null;
        return h('div', { className: 'dshcb-toolbar' },
          h('div', { className: 'dshcb-controls' },
            h('div', { className: 'dshcb-control' },
              h('span', { className: 'dshcb-control-label' }, t('model')),
              h('div', { className: 'dshcb-select-wrap' }, modelSelect())),
            h('div', { className: 'dshcb-control' },
              h('span', { className: 'dshcb-control-label' }, t('effort')),
              h('div', { className: 'dshcb-select-wrap' }, effortSelect()))),
          h('div', { className: 'dshcb-toolbar-spacer' }),
          contextLabel && h('span', { className: 'dshcb-chip', title: t('usage') }, glyph('spark', 12), contextLabel),
          h('div', { className: 'dshcb-actions' },
            button(t('history'), { icon: 'clock', disabled: controlBusy, onClick: () => void openHistory() }),
            button(t('newChat'), { icon: 'plus', disabled: controlBusy || busy, onClick: () => void request('new') }),
            button(t('refresh'), {
              icon: 'refresh',
              disabled: controlBusy || isBusy('refresh'),
              onClick: () => void request('refresh'),
            })));
      }

      function feed() {
        return h('div', { className: 'dshcb-feed', 'aria-label': t('panel') },
          (snapshot?.items ?? []).map(item => {
            if (item.kind === 'tool') {
              return h(ToolRow, {
                key: item.id, item, t,
                disabled: controlBusy || streamError, act: request,
              });
            }
            if (item.kind === 'reasoning') return h(ReasoningRow, { key: item.id, item, t });
            return h(MessageRow, { key: item.id, item, t });
          }));
      }

      function body() {
        const items = snapshot?.items ?? [];
        const suggestions = [t('suggestInspect'), t('suggestExplain'), t('suggestTests')];
        return h('div', { className: 'dshcb-scroll', ref: pane, onScroll: event => {
          const el = event.currentTarget;
          stickToEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
        } },
        h('div', { className: 'dshcb-flow' },
          !connected && setupCard(),
          connected && !items.length && !busy && h('div', { className: 'dshcb-empty' },
            h('div', { className: 'dshcb-empty-glyph' }, h(Icon, { size: 26 })),
            h('h2', null, t('empty')),
            h('p', null, t('emptyHelp')),
            h('div', { className: 'dshcb-suggestions' },
              suggestions.map(text => h('button', {
                key: text, type: 'button', className: 'dshcb-suggestion',
                onClick: () => { setDraft(text); composerRef.current?.focus(); },
              }, text)))),
          connected && !binding?.native && !binding?.commandToolEnabled
            && h('p', { className: 'dshcb-note' }, t('commandNeedsNewThread')),
          plan && h(PlanCard, { plan, t }),
          feed()));
      }

      function composer() {
        return h('form', {
          className: 'dshcb-composer',
          onSubmit: event => {
            event.preventDefault();
            void send();
          },
        },
        h('div', { className: 'dshcb-compose-box' },
          h('textarea', {
            className: 'dshcb-text', rows: 2, maxLength: 12000, value: draft, ref: composerRef,
            'aria-label': t('placeholder'), placeholder: t('placeholder'),
            onChange: event => setDraft(event.target.value),
            onKeyDown: event => {
              if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              void send();
            },
          }),
          h('div', { className: 'dshcb-compose-bar' },
            h('span', { className: 'dshcb-kbd-hint' }, t('composerHint')),
            busy && button(t('stop'), {
              className: 'dshcb-ghost', icon: 'stop', disabled: isBusy('stop'),
              onClick: () => void request('stop'),
            }),
            !busy && button(t('send'), {
              type: 'submit', className: 'dshcb-send-btn', icon: 'send',
              disabled: streamError || busy || controlBusy || isBusy('send') || !draft.trim(),
            }, true, true))));
      }

      function statusLine() {
        if (!totalUsage && !limits?.primary && !limits?.secondary) return null;
        const tokenText = totalUsage && (formatCount(totalUsage.totalTokens ?? (totalUsage.inputTokens + totalUsage.outputTokens))
          + (totalUsage.cachedInputTokens ? ' \u00b7 ' + t('cached') + ' ' + formatCount(totalUsage.cachedInputTokens) : ''));
        return h('div', { className: 'dshcb-status', 'aria-label': t('usage') },
          totalUsage && h('span', { className: 'dshcb-chip' }, glyph('spark', 11), t('tokens') + ': ' + tokenText),
          limits?.primary && meter(t('limitPrimary'), limits.primary.usedPercent),
          limits?.secondary && meter(t('limitSecondary'), limits.secondary.usedPercent));
      }

      function footer() {
        if (!connected && !notice) return null;
        return h('footer', { className: 'dshcb-footer' },
          notice && h('div', { className: 'dshcb-error', role: 'alert' }, notice),
          connected && composer(),
          connected && statusLine());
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
        const rows = drawer.threads.map(thread => h('button', {
          key: thread.id, type: 'button', className: 'dshcb-thread',
          'data-active': thread.id === binding?.threadId,
          disabled: controlBusy || busy,
          onClick: () => void resume(thread.id),
        },
        h('span', { className: 'dshcb-thread-name' },
          thread.name || thread.preview || thread.id),
        h('span', { className: 'dshcb-thread-meta' },
          [thread.model, thread.updatedAt ? relativeTime(thread.updatedAt) : null]
            .filter(Boolean).join(' \u00b7 '))));
        return h('div', { className: 'dshcb-overlay', role: 'dialog', 'aria-label': t('history') },
          h('div', { className: 'dshcb-drawer' },
            head,
            drawer.loading && h('p', { className: 'dshcb-note' }, t('loading')),
            !drawer.loading && !drawer.threads.length && h('p', { className: 'dshcb-note' }, t('noHistory')),
            rows));
      }

      return h('section', { className: 'dshcb' },
        h('style', null, styles),
        header(),
        connected && toolbar(),
        body(),
        footer(),
        drawer && drawerOverlay());

    }
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(panelId, { en, zh }));
        const t = ctx.locale.bind(panelId);
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: panelId, locale: panelId,
        }, () => h(Panel, { t })));
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: panelId, order: 25, locale: panelId,
          label: () => t('panel'),
        }, Icon));
      },
    };
  },
});
