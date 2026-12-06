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
      terminals: 'Local terminal sessions', terminalLog: 'Terminal output', terminalStop: 'Stop process',
      terminalInput: 'Terminal input', terminalSend: 'Send line', terminalStopping: 'Stopping',
      terminalUnknown: 'Result unknown', terminalApproval: 'Starts a local terminal session.',
      terminalInteractiveApproval: 'Starts a local terminal session that accepts input from you and Codex.',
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
      terminals: '本机终端会话', terminalLog: '终端输出', terminalStop: '停止进程',
      terminalInput: '终端输入', terminalSend: '发送一行', terminalStopping: '正在停止',
      terminalUnknown: '结果未知', terminalApproval: '将在本机启动终端会话。',
      terminalInteractiveApproval: '将在本机启动终端会话，你和 Codex 都可以向它输入。',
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
    };
    const toolNames = {
      local_git_status: 'git', local_list_files: 'list', local_read_file: 'read', local_run_tests: 'test',
      local_run_command: 'command', native_command: 'command', web_search: 'web', apply_patch: 'applyPatch',
    };
    const changeNames = { write: 'fileWrite', remove: 'fileRemove', mkdir: 'directoryCreate' };
    const statusKeys = {
      approval: 'waiting', queued: 'queued', running: 'running', completed: 'completed',
      failed: 'failed', declined: 'declined', stopped: 'stopped', unknown: 'terminalUnknown',
    };
    const terminalStatusKeys = {
      ...statusKeys, waiting: 'waiting', starting: 'queued', stopping: 'terminalStopping',
      timedOut: 'commandTimedOut', timed_out: 'commandTimedOut',
    };
    const styles = [
      '.dshcb{height:100%;min-height:0;width:100%;display:flex;flex-direction:column;color:var(--dsw-alias-label-primary);font:inherit;position:relative;}',
      '.dshcb *{box-sizing:border-box;}',
      '.dshcb-head{padding:14px 24px;display:flex;justify-content:space-between;align-items:center;gap:16px;border-bottom:1px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 18%,transparent);}',
      '.dshcb-brand{display:flex;align-items:center;gap:12px;min-width:0;}',
      '.dshcb-brand svg{flex:none;color:var(--dsw-alias-state-business-primary);}',
      '.dshcb-head h1,.dshcb-card h2,.dshcb-empty h2{margin:0;font-weight:640;letter-spacing:-.02em;}',
      '.dshcb-head h1{font-size:19px;}',
      '.dshcb-sub{font-size:12px;color:var(--dsw-alias-label-secondary);display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:min(52vw,560px);}',
      '.dshcb-meta{display:flex;align-items:center;gap:10px;font-size:12px;flex:none;}',
      '.dshcb-state{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary);}',
      '.dshcb-state::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;}',
      '.dshcb-state[data-connected="true"]{color:var(--dsw-alias-state-business-primary);}',
      '.dshcb-badge{display:inline-flex;align-items:center;gap:4px;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:600;border:1px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 25%,transparent);color:var(--dsw-alias-label-secondary);text-transform:capitalize;}',
      '.dshcb-toolbar{display:flex;align-items:center;gap:10px;padding:8px 24px;border-bottom:1px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 12%,transparent);flex-wrap:wrap;}',
      '.dshcb-field{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--dsw-alias-label-secondary);}',
      '.dshcb-field-label{font-weight:550;}',
      '.dshcb-select{font:inherit;font-size:12px;color:var(--dsw-alias-label-primary);background:transparent;border:1px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 25%,transparent);border-radius:7px;padding:4px 7px;max-width:260px;}',
      '.dshcb-select:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px;}',
      '.dshcb-toolbar-spacer{flex:1;}',
      '.dshcb-chip{font-size:11px;color:var(--dsw-alias-label-secondary);padding:3px 8px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);white-space:nowrap;}',
      '.dshcb-scroll{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;}',
      '.dshcb-flow{width:min(100%,820px);margin:0 auto;padding:20px 24px 24px;}',
      '.dshcb-card{max-width:530px;margin:clamp(18px,6vh,72px) auto 26px;border:1px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 20%,transparent);border-radius:14px;padding:22px;}',
      '.dshcb-card h2,.dshcb-empty h2{font-size:21px;line-height:1.25;}',
      '.dshcb-card p,.dshcb-empty p{color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.55;margin:8px 0 20px;}',
      '.dshcb-label{display:block;margin-bottom:15px;font-size:13px;font-weight:550;}',
      '.dshcb-check{display:flex;align-items:center;gap:8px;cursor:pointer;}',
      '.dshcb-hint{font-size:11px;color:var(--dsw-alias-label-secondary);margin:4px 0 0;}',
      '.dshcb-input,.dshcb-text{font:inherit;color:inherit;border:1px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 25%,transparent);border-radius:8px;background:transparent;width:100%;}',
      '.dshcb-input{display:block;margin-top:6px;padding:9px 10px;font-size:13px;}',
      '.dshcb-text{min-height:72px;max-height:240px;resize:vertical;padding:10px 12px;line-height:1.45;}',
      '.dshcb-input:focus-visible,.dshcb-text:focus-visible,.dshcb-btn:focus-visible,.dshcb-select:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px;}',
      '.dshcb-btn{font:inherit;font-size:12px;font-weight:550;color:inherit;padding:6px 11px;border:1px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 20%,transparent);border-radius:8px;background:transparent;cursor:pointer;white-space:nowrap;}',
      '.dshcb-btn:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);}',
      '.dshcb-btn:disabled{opacity:.46;cursor:default;}',
      '.dshcb-primary{color:var(--dsw-alias-state-business-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 37%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 11%,transparent);}',
      '.dshcb-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;}',
      '.dshcb-saved{display:flex;flex-direction:column;gap:6px;margin-bottom:18px;}',
      '.dshcb-saved-row{display:flex;align-items:center;gap:6px;border:1px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 16%,transparent);border-radius:9px;padding:6px 8px;}',
      '.dshcb-saved-main{display:flex;flex-direction:column;align-items:flex-start;gap:2px;flex:1;min-width:0;background:transparent;border:0;color:inherit;font:inherit;cursor:pointer;text-align:left;padding:2px;}',
      '.dshcb-saved-main:hover{color:var(--dsw-alias-state-business-primary);}',
      '.dshcb-empty{margin:clamp(22px,12vh,150px) 0 16px;}',
      '.dshcb-feed{display:flex;flex-direction:column;gap:15px;}',
      '.dshcb-message{min-width:0;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55;font-size:14px;}',
      '.dshcb-message[data-user="true"]{align-self:flex-end;max-width:90%;padding:9px 13px;border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 11%,transparent);}',
      '.dshcb-speaker{display:block;margin-bottom:4px;font-size:11px;color:var(--dsw-alias-label-secondary);font-weight:600;}',
      '.dshcb-tool{border:1px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 19%,transparent);border-inline-start:3px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 40%,transparent);border-radius:8px;padding:10px 12px;font-size:12px;min-width:0;}',
      '.dshcb-tool[data-status="approval"]{border-inline-start-color:var(--dsw-alias-state-business-primary);}',
      '.dshcb-tool-title{display:flex;align-items:baseline;gap:10px;margin-bottom:4px;}',
      '.dshcb-tool-path,.dshcb-tool-title span,.dshcb-tool-label{color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;}',
      '.dshcb-tool code,.dshcb-tool pre{white-space:pre-wrap;overflow-wrap:anywhere;font-family:ui-monospace,monospace;display:block;margin:6px 0;}',
      '.dshcb-tool pre{max-height:280px;overflow:auto;padding:8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);border-radius:6px;}',
      '.dshcb-tool pre.dshcb-command{direction:ltr;unicode-bidi:isolate;tab-size:4;}',
      '.dshcb-tool pre[tabindex]:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px;}',
      '.dshcb-tool details>summary{cursor:pointer;color:var(--dsw-alias-label-secondary);}',
      '.dshcb-terminals{display:grid;gap:7px;margin-top:16px;}',
      '.dshcb-terminals h2{margin:0;font-size:13px;font-weight:600;}',
      '.dshcb-terminal>summary{cursor:pointer;overflow-wrap:anywhere;}',
      '.dshcb-terminal>summary strong{margin-inline-end:8px;white-space:pre-wrap;unicode-bidi:isolate;}',
      '.dshcb-terminal .dshcb-tool-path{margin-top:6px;}',
      '.dshcb-terminal-form{display:flex;align-items:center;gap:6px;margin-top:8px;}',
      '.dshcb-terminal-form .dshcb-input{flex:1;min-width:0;margin:0;padding:5px 8px;font-family:ui-monospace,monospace;}',
      '.dshcb-reasoning{border:1px dashed color-mix(in srgb,var(--dsw-alias-label-secondary) 22%,transparent);border-radius:8px;padding:8px 10px;font-size:12px;color:var(--dsw-alias-label-secondary);}',
      '.dshcb-reasoning>summary{cursor:pointer;font-weight:550;color:var(--dsw-alias-label-secondary);}',
      '.dshcb-reasoning-body{margin-top:6px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.5;max-height:260px;overflow:auto;}',
      '.dshcb-plan{border:1px solid color-mix(in srgb,var(--dsw-alias-state-business-primary) 24%,transparent);border-radius:10px;padding:10px 12px;margin-bottom:15px;font-size:12px;background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 5%,transparent);}',
      '.dshcb-plan-title{font-weight:600;margin-bottom:6px;}',
      '.dshcb-plan-explain{margin:0 0 6px;color:var(--dsw-alias-label-secondary);}',
      '.dshcb-plan ol{margin:0;padding-inline-start:4px;list-style:none;display:flex;flex-direction:column;gap:3px;}',
      '.dshcb-plan li{display:flex;gap:7px;line-height:1.35;}',
      '.dshcb-plan-mark{flex:none;width:1em;color:var(--dsw-alias-state-business-primary);}',
      '.dshcb-plan li[data-status="completed"]{color:var(--dsw-alias-label-secondary);}',
      '.dshcb-note{margin:0 0 16px;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.5;}',
      '.dshcb-footer{padding:10px 24px 12px;border-top:1px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 16%,transparent);}',
      '.dshcb-composer{width:min(100%,772px);margin:0 auto;}',
      '.dshcb-composer .dshcb-actions{justify-content:flex-end;margin-top:6px;}',
      '.dshcb-status{width:min(100%,772px);margin:6px auto 0;display:flex;gap:14px;flex-wrap:wrap;font-size:11px;color:var(--dsw-alias-label-secondary);}',
      '.dshcb-error{margin:0 auto 11px;max-width:772px;font-size:13px;color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere;}',
      '.dshcb-overlay{position:absolute;inset:0;background:color-mix(in srgb,var(--dsw-alias-label-primary) 26%,transparent);display:flex;justify-content:flex-end;z-index:5;}',
      '.dshcb-drawer{width:min(420px,92%);height:100%;overflow:auto;background:var(--dsw-alias-surface-primary,#fff);border-inline-start:1px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 20%,transparent);padding:16px;display:flex;flex-direction:column;gap:8px;}',
      '.dshcb-drawer-head{display:flex;align-items:center;gap:8px;margin-bottom:4px;}',
      '.dshcb-drawer-head strong{flex:none;}',
      '.dshcb-drawer-head .dshcb-input{margin:0;flex:1;}',
      '.dshcb-thread{display:flex;flex-direction:column;align-items:flex-start;gap:2px;width:100%;text-align:left;background:transparent;border:1px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 16%,transparent);border-radius:9px;padding:8px 10px;font:inherit;color:inherit;cursor:pointer;}',
      '.dshcb-thread:hover{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 40%,transparent);}',
      '.dshcb-thread[data-active="true"]{border-color:var(--dsw-alias-state-business-primary);}',
      '.dshcb-thread-name{font-size:13px;font-weight:550;overflow-wrap:anywhere;}',
      '.dshcb-thread-meta{font-size:11px;color:var(--dsw-alias-label-secondary);}',
      '@media(max-width:520px){.dshcb-head,.dshcb-toolbar,.dshcb-footer{padding-inline:12px}.dshcb-flow{padding:14px 12px}.dshcb-card{margin:10px auto;padding:15px}.dshcb-meta{gap:6px}.dshcb-brand{gap:6px}.dshcb-sub{max-width:44vw}}',
    ].join('\n');

    function Icon({ className, size = 21 } = {}) {
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'none', className,
        stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true,
      }, h('path', { d: 'M4.5 8h12a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2h-12a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Zm1.5 4 2.5 2.5L6 17m5.5 0H15M16 4a6 6 0 0 1 5 5m-5-2a3 3 0 0 1 2 2' }));
    }

    function button(text, props = {}, primary = false) {
      return h('button', { type: 'button', className: 'dshcb-btn' + (primary ? ' dshcb-primary' : ''), ...props }, text);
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

    function LiveOutput({ output, t, label = t('liveOutput') }) {
      const pane = useRef(null);
      const stickToEnd = useRef(true);
      useLayoutEffect(() => {
        const view = pane.current;
        if (view && stickToEnd.current) view.scrollTop = view.scrollHeight;
      }, [output.text]);
      return h('div', null,
        h('div', { className: 'dshcb-tool-label' }, label),
        h('pre', { ref: pane, tabIndex: 0, 'aria-label': label, onScroll: event => {
          const view = event.currentTarget;
          stickToEnd.current = view.scrollHeight - view.scrollTop - view.clientHeight < 24;
        } }, output.text),
        output.truncated && h('span', { className: 'dshcb-tool-label' }, t('truncated')));
    }

    function terminalText(output) {
      if (typeof output !== 'string') return '';
      // Keep terminal output as text. Drop escape sequences, including OSC hyperlinks.
      return output
        .replace(/(?:\x1b[\]PX^_]|[\x90\x98\x9d-\x9f])[^\x07\x1b\x9c]*(?:\x07|\x1b\\|\x9c|$)/g, '')
        .replace(/(?:\x1b\[|\x9b)[0-?]*[ -/]*[@-~]/g, '')
        .replace(/\x1b[ -/]*[@-~]/g, '')
        .replace(/\r\n?/g, '\n')
        .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
    }

    function TerminalRow({ terminal, t, disabled, isBusy, act }) {
      const { id, status } = terminal;
      const running = status === 'running';
      const active = running || status === 'starting' || status === 'waiting';
      const stopKey = 'terminal_stop:' + id;
      const inputKey = 'terminal_input:' + id;
      const stopping = isBusy(stopKey) || status === 'stopping';
      const blockInput = disabled || stopping || isBusy(inputKey);
      const output = terminalText(terminal.output);
      return h('details', { className: 'dshcb-tool dshcb-terminal', open: active ? true : undefined },
        h('summary', null,
          h('strong', null, terminal.command || t('command')),
          h('span', { className: 'dshcb-tool-label', role: 'status' },
            t(terminalStatusKeys[status] ?? 'terminalUnknown'),
            Number.isInteger(terminal.exitCode) && ' · ' + t('exit') + ' ' + terminal.exitCode)),
        terminal.workdir && h('div', { className: 'dshcb-tool-path' }, terminal.workdir),
        (output || terminal.truncated) && h(LiveOutput, {
          t, label: t('terminalLog'), output: { text: output, truncated: terminal.truncated },
        }),
        running && terminal.inputOpen === true && h('form', {
          className: 'dshcb-terminal-form',
          onSubmit: async event => {
            event.preventDefault();
            if (blockInput) return;
            const input = event.currentTarget.elements.terminalInput;
            const value = input.value;
            const result = await act('terminal_input', { id, text: value + (terminal.tty === true ? '\r' : '\n') }, inputKey);
            if (result?.ok === true && input.value === value) input.value = '';
          },
        },
        h('input', { className: 'dshcb-input', name: 'terminalInput', type: 'text',
          'aria-label': t('terminalInput'), placeholder: t('terminalInput'),
          autoComplete: 'off', spellCheck: false, maxLength: 2048, disabled: blockInput }),
        button(t('terminalSend'), { type: 'submit', disabled: blockInput })),
        active && h('div', { className: 'dshcb-actions' },
          button(t('terminalStop'), {
            disabled: disabled || stopping,
            onClick: () => void act('terminal_stop', { id }, stopKey),
          })));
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
      return h('article', { className: 'dshcb-tool', 'data-status': item.status },
        h('div', { className: 'dshcb-tool-title' }, h('strong', null, title), h('span', null, t(status))),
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
        item.status === 'approval' && item.terminal === true && h('p', { className: 'dshcb-hint' },
          t(item.interactive === true ? 'terminalInteractiveApproval' : 'terminalApproval')),
        item.change && ['before', 'after'].map(side => typeof item.change[side] === 'string'
          && h('section', { key: side }, h('div', { className: 'dshcb-tool-label' }, t(side)),
            h('pre', { className: 'dshcb-command', tabIndex: 0, 'aria-label': t(side) },
              item.change[side].replace(/[\p{Cf}\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/gu,
                character => '\\u{' + character.codePointAt(0).toString(16) + '}')))),
        item.status === 'approval' && h('div', { className: 'dshcb-actions' },
          button(t(item.change ? 'applyChange' : 'run'), { disabled, onClick: () => act('approve', { id: item.id, allow: true }) }, true),
          button(t('deny'), { disabled, onClick: () => act('approve', { id: item.id, allow: false }) })),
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
      if (!text) return running ? h('div', { className: 'dshcb-reasoning' }, t('thinking')) : null;
      return h('details', { className: 'dshcb-reasoning', open: running ? true : undefined },
        h('summary', null, running ? t('thinking') : t('reasoning')),
        h('div', { className: 'dshcb-reasoning-body' }, text));
    }

    function PlanCard({ plan, t }) {
      const steps = Array.isArray(plan?.steps) ? plan.steps : [];
      return h('section', { className: 'dshcb-plan', 'aria-label': t('plan') },
        h('div', { className: 'dshcb-plan-title' }, t('plan')),
        plan?.explanation && h('p', { className: 'dshcb-plan-explain' }, plan.explanation),
        h('ol', null, steps.map((step, index) => h('li', { key: index, 'data-status': step.status },
          h('span', { className: 'dshcb-plan-mark', 'aria-hidden': true },
            step.status === 'completed' ? '✓' : step.status === 'inProgress' ? '◐' : '○'),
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

      async function request(action, data = {}, key = action) {
        if (inFlight.current.has(key)) return null;
        inFlight.current.add(key);
        setBusyActions(list => list.includes(key) ? list : [...list, key]);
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
          inFlight.current.delete(key);
          setBusyActions(list => list.filter(entry => entry !== key));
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
          h('div', { className: 'dshcb-tool-label' }, t('savedConnections')),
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
          entry.native && h('span', { className: 'dshcb-badge' }, t('nativeActive'))),
          button(t('connect'), { disabled: controlBusy || connecting, onClick: () => void connect(entry) }),
          button('\u00d7', {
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
          }, true),
          binding && button(t('newThread'), {
            disabled: controlBusy || streamError || connecting || !alias.trim() || !workspace.trim(),
            onClick: () => void connect({ fresh: true }),
          })));
      }

      function header() {
        return h('header', { className: 'dshcb-head' },
          h('div', { className: 'dshcb-brand' },
            h(Icon, { size: 26 }),
            h('div', { style: { minWidth: 0 } },
              h('h1', null, t('panel')),
              h('span', { className: 'dshcb-sub', title: binding?.workspace || '' }, surfaceHint),
              connected && binding?.native && h('span', { className: 'dshcb-badge' }, t('nativeActive')))),
          h('div', { className: 'dshcb-meta' },
            account?.planType && h('span', { className: 'dshcb-badge' }, account.planType),
            h('span', { className: 'dshcb-state', 'data-connected': connected, role: 'status' },
              t(!snapshot ? 'loading' : streamError ? 'disconnected' : snapshot.status)),
            (connected || connecting) && button(t('disconnect'), {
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
          h('label', { className: 'dshcb-field' },
            h('span', { className: 'dshcb-field-label' }, t('model')), modelSelect()),
          h('label', { className: 'dshcb-field' },
            h('span', { className: 'dshcb-field-label' }, t('effort')), effortSelect()),
          h('div', { className: 'dshcb-toolbar-spacer' }),
          contextLabel && h('span', { className: 'dshcb-chip', title: t('usage') }, contextLabel),
          h('div', { className: 'dshcb-actions' },
            button(t('history'), { disabled: controlBusy, onClick: () => void openHistory() }),
            button(t('newChat'), { disabled: controlBusy || busy, onClick: () => void request('new') }),
            button(t('refresh'), {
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

      function terminalPanel() {
        if (!snapshot?.terminals?.length) return null;
        return h('section', { className: 'dshcb-terminals', 'aria-label': t('terminals') },
          h('h2', null, t('terminals')),
          snapshot.terminals.map(terminal => h(TerminalRow, {
            key: terminal.id, terminal, t, isBusy, act: request, disabled: streamError,
          })));
      }

      function body() {
        return h('div', { className: 'dshcb-scroll', ref: pane, onScroll: event => {
          const el = event.currentTarget;
          stickToEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
        } },
        h('div', { className: 'dshcb-flow' },
          !connected && setupCard(),
          connected && !snapshot.items.length && !busy && h('div', { className: 'dshcb-empty' },
            h('h2', null, t('empty')), h('p', null, t('emptyHelp'))),
          connected && !binding?.native && !binding?.commandToolEnabled
            && h('p', { className: 'dshcb-note' }, t('commandNeedsNewThread')),
          plan && h(PlanCard, { plan, t }),
          feed(),
          terminalPanel()));
      }

      function composer() {
        return h('form', {
          className: 'dshcb-composer',
          onSubmit: event => {
            event.preventDefault();
            void send();
          },
        },
        h('textarea', {
          className: 'dshcb-text', rows: 3, maxLength: 12000, value: draft, 'aria-label': t('placeholder'),
          placeholder: t('placeholder'), onChange: event => setDraft(event.target.value),
          onKeyDown: event => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            void send();
          },
        }),
        h('div', { className: 'dshcb-actions' },
          busy && button(t('stop'), { disabled: isBusy('stop'), onClick: () => void request('stop') }),
          button(t('send'), {
            type: 'submit', disabled: streamError || busy || controlBusy || isBusy('send') || !draft.trim(),
          }, true)));
      }

      function statusLine() {
        if (!totalUsage && !limits?.primary && !limits?.secondary) return null;
        const tokenText = totalUsage && (formatCount(totalUsage.totalTokens ?? (totalUsage.inputTokens + totalUsage.outputTokens))
          + (totalUsage.cachedInputTokens ? ' \u00b7 ' + t('cached') + ' ' + formatCount(totalUsage.cachedInputTokens) : ''));
        return h('div', { className: 'dshcb-status' },
          totalUsage && h('span', null, t('tokens') + ': ' + tokenText),
          limits?.primary && h('span', null,
            t('limitPrimary') + ' ' + (limits.primary.usedPercent ?? '\u2014') + '%'),
          limits?.secondary && h('span', null,
            t('limitSecondary') + ' ' + (limits.secondary.usedPercent ?? '\u2014') + '%'));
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
          button('\u00d7', { 'aria-label': t('close'), onClick: () => setDrawer(null) }));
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
