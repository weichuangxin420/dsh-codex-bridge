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
      newThread: 'New conversation', disconnect: 'Disconnect', disconnected: 'Disconnected',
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
    };
    const zh = {
      panel: 'Codex', cloud: 'SSH 主机', workspace: '本地工作区', connect: '连接',
      newThread: '新会话', disconnect: '断开', disconnected: '未连接', connecting: '连接中',
      connected: '已连接', loading: '正在加载…', setup: '连接 Codex',
      setupHelp: '输入 OpenSSH 配置中的主机别名，并指定本机的项目目录。',
      empty: '从当前项目开始', emptyHelp: '可以让 Codex 查看项目，或提出要在本机运行的命令。',
      placeholder: '发消息给 Codex', send: '发送', stop: '停止本轮', you: '你',
      run: '在本机运行', deny: '拒绝', output: '工具输出',
      waiting: '等待审批', queued: '准备中', running: '在本机运行', completed: '已完成',
      failed: '失败', declined: '已拒绝', stopped: '已停止', truncated: '输出已截断',
      stdout: '标准输出', stderr: '错误输出', exit: '退出码',
      git: 'Git 状态', list: '列出文件', read: '读取文件', test: '运行测试', command: '运行命令',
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
    };
    const toolNames = {
      local_git_status: 'git', local_list_files: 'list', local_read_file: 'read', local_run_tests: 'test',
      local_run_command: 'command', native_command: 'command',
    };
    const changeNames = { write: 'fileWrite', remove: 'fileRemove', mkdir: 'directoryCreate' };
    const statusKeys = {
      approval: 'waiting', queued: 'queued', running: 'running', completed: 'completed',
      failed: 'failed', declined: 'declined', stopped: 'stopped',
    };
    const styles = [
      '.dshcb{height:100%;min-height:0;width:100%;display:flex;flex-direction:column;color:var(--dsw-alias-label-primary);font:inherit;}',
      '.dshcb *{box-sizing:border-box;}',
      '.dshcb-head{padding:16px 24px;display:flex;justify-content:space-between;align-items:center;gap:16px;border-bottom:1px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 18%,transparent);}',
      '.dshcb-brand{display:flex;align-items:center;gap:12px;min-width:0;}',
      '.dshcb-brand svg{flex:none;color:var(--dsw-alias-state-business-primary);}',
      '.dshcb-head h1,.dshcb-card h2,.dshcb-empty h2{margin:0;font-weight:640;letter-spacing:-.02em;}',
      '.dshcb-head h1{font-size:19px;}',
      '.dshcb-sub{font-size:12px;color:var(--dsw-alias-label-secondary);display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.dshcb-meta{display:flex;align-items:center;gap:10px;font-size:12px;flex:none;}',
      '.dshcb-state{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary);}',
      '.dshcb-state::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;}',
      '.dshcb-state[data-connected="true"]{color:var(--dsw-alias-state-business-primary);}',
      '.dshcb-scroll{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;}',
      '.dshcb-flow{width:min(100%,820px);margin:0 auto;padding:24px 24px 28px;}',
      '.dshcb-card{max-width:510px;margin:clamp(18px,7vh,88px) auto 26px;border:1px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 20%,transparent);border-radius:14px;padding:22px;}',
      '.dshcb-card h2,.dshcb-empty h2{font-size:21px;line-height:1.25;}',
      '.dshcb-card p,.dshcb-empty p{color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.55;margin:8px 0 20px;}',
      '.dshcb-label{display:block;margin-bottom:15px;font-size:13px;font-weight:550;}',
      '.dshcb-check{display:flex;align-items:center;gap:8px;cursor:pointer;}',
      '.dshcb-input,.dshcb-text{font:inherit;color:inherit;border:1px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 25%,transparent);border-radius:8px;background:transparent;width:100%;}',
      '.dshcb-input{display:block;margin-top:6px;padding:9px 10px;font-size:13px;}',
      '.dshcb-text{min-height:74px;max-height:220px;resize:vertical;padding:10px 12px;line-height:1.45;}',
      '.dshcb-input:focus-visible,.dshcb-text:focus-visible,.dshcb-btn:focus-visible,.dshcb details>summary:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px;}',
      '.dshcb-btn{font:inherit;font-size:12px;font-weight:550;color:inherit;padding:7px 11px;border:1px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 20%,transparent);border-radius:8px;background:transparent;cursor:pointer;white-space:nowrap;}',
      '.dshcb-btn:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);}',
      '.dshcb-btn:disabled{opacity:.46;cursor:default;}',
      '.dshcb-primary{color:var(--dsw-alias-state-business-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 37%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 11%,transparent);}',
      '.dshcb-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;}',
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
      '.dshcb-note{margin:0 0 16px;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.5;}',
      '.dshcb-footer{padding:10px 24px 15px;border-top:1px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 16%,transparent);}',
      '.dshcb-footer form{width:min(100%,772px);margin:0 auto;}',
      '.dshcb-footer .dshcb-actions{justify-content:flex-end;margin-top:6px;}',
      '.dshcb-error{margin:0 auto 11px;max-width:772px;font-size:13px;color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere;}',
      '@media(max-width:520px){.dshcb-head,.dshcb-footer{padding-inline:12px}.dshcb-flow{padding:14px 12px}.dshcb-card{margin:10px auto;padding:15px}.dshcb-meta{gap:6px}.dshcb-brand{gap:6px}}',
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
        item.change && ['before', 'after'].map(side => typeof item.change[side] === 'string'
          && h('section', { key: side }, h('div', { className: 'dshcb-tool-label' }, t(side)),
            h('pre', { className: 'dshcb-command', tabIndex: 0, 'aria-label': t(side) },
              item.change[side].replace(/[\p{Cf}\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/gu,
                character => '\\u{' + character.codePointAt(0).toString(16) + '}')))),
        item.status === 'approval' && h('div', { className: 'dshcb-actions' },
          button(t(item.change ? 'applyChange' : 'run'), { disabled, onClick: () => act('approve', { id: item.id, allow: true }) }, true),
          button(t('deny'), { disabled, onClick: () => act('approve', { id: item.id, allow: false }) })),
        item.status === 'running' && item.liveOutput?.text && h(LiveOutput, { output: item.liveOutput, t }),
        item.output && h('details', { open: isCommand }, h('summary', null, t('output')),
          h(ToolOutput, { output: item.output, value: result, t })));
    }

    function Panel({ t }) {
      const [snapshot, setSnapshot] = useState(null);
      const [alias, setAlias] = useState('');
      const [workspace, setWorkspace] = useState('');
      const [native, setNative] = useState(true);
      const [draft, setDraft] = useState('');
      const [request, setRequest] = useState('');
      const [controlBusy, setControlBusy] = useState(false);
      const [error, setError] = useState(null);
      const [streamError, setStreamError] = useState(false);
      const seeded = useRef(false);
      const inFlight = useRef(false);
      const controlInFlight = useRef(false);
      const pane = useRef(null);
      const stickToEnd = useRef(true);
      const wasConnected = useRef(false);
      const connected = snapshot?.status === 'connected';
      const connecting = snapshot?.status === 'connecting';
      const controlDisabled = controlBusy;
      const disabled = Boolean(request) || controlBusy || streamError;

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

      useLayoutEffect(() => {
        const view = pane.current;
        if (view && connected && (stickToEnd.current || !wasConnected.current)) {
          view.scrollTop = view.scrollHeight;
        }
        if (view && !connected && wasConnected.current) view.scrollTop = 0;
        wasConnected.current = connected;
      }, [snapshot, connected]);

      async function act(action, data = {}) {
        const isControl = action === 'stop' || action === 'disconnect';
        const gate = isControl ? controlInFlight : inFlight;
        if (gate.current || (!isControl && (streamError || controlInFlight.current))) return false;
        gate.current = true;
        if (isControl) setControlBusy(true);
        else setRequest(action);
        setError(null);
        try {
          const response = await fetch(route + action, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
          });
          const value = await response.json();
          if (!response.ok) {
            setError(value);
            return false;
          }
          return true;
        } catch {
          setError({ code: 'operation_failed' });
          return false;
        } finally {
          gate.current = false;
          if (isControl) setControlBusy(false);
          else setRequest('');
        }
      }

      async function send() {
        const text = draft.trim();
        if (!connected || snapshot.busy || disabled || !text) return;
        stickToEnd.current = true;
        if (await act('send', { text })) setDraft(current => current.trim() === text ? '' : current);
      }

      const notice = streamError ? t('streamError') : errorText(t, error || snapshot?.error);
      const workspaceHint = snapshot?.binding?.workspace;
      return h('section', { className: 'dshcb' },
        h('style', null, styles),
        h('header', { className: 'dshcb-head' },
          h('div', { className: 'dshcb-brand' }, h(Icon, { size: 26 }), h('div', { style: { minWidth: 0 } },
            h('h1', null, t('panel')),
            workspaceHint && h('span', { className: 'dshcb-sub', title: workspaceHint }, workspaceHint),
            connected && snapshot.binding?.native && h('span', { className: 'dshcb-sub' }, t('nativeActive')))),
          h('div', { className: 'dshcb-meta' },
            h('span', { className: 'dshcb-state', 'data-connected': connected, role: 'status' },
              t(!snapshot ? 'loading' : streamError ? 'disconnected' : snapshot.status)),
            (connected || connecting) && button(t('disconnect'), { disabled: controlDisabled, onClick: () => act('disconnect') }))),
        h('div', { className: 'dshcb-scroll', ref: pane, onScroll: event => {
          const el = event.currentTarget;
          stickToEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
        } }, h('div', { className: 'dshcb-flow' },
          snapshot && !connected && h('form', { className: 'dshcb-card', onSubmit: event => {
            event.preventDefault();
            if (!disabled && !connecting) act('connect', { alias: alias.trim(), workspace: workspace.trim(), native });
          } }, h('h2', null, t('setup')), h('p', null, t('setupHelp')),
          h('label', { className: 'dshcb-label' }, t('cloud'), h('input', { className: 'dshcb-input', value: alias, required: true,
            autoComplete: 'off', spellCheck: false, placeholder: 'codex-vps', maxLength: 128, onChange: e => setAlias(e.target.value) })),
          h('label', { className: 'dshcb-label' }, t('workspace'), h('input', { className: 'dshcb-input', value: workspace, required: true,
            autoComplete: 'off', spellCheck: false, placeholder: '/path/to/project', maxLength: 2048, onChange: e => setWorkspace(e.target.value) })),
          h('label', { className: 'dshcb-label dshcb-check' },
            h('input', { type: 'checkbox', checked: native, disabled: connecting, onChange: e => setNative(e.target.checked) }), t('nativeMode')),
          h('div', { className: 'dshcb-actions' },
            button(t(connecting ? 'connecting' : 'connect'), { type: 'submit', disabled: disabled || connecting || !alias.trim() || !workspace.trim() }, true),
            snapshot.binding && button(t('newThread'), { disabled: disabled || connecting || !alias.trim() || !workspace.trim(),
              onClick: () => act('connect', { alias: alias.trim(), workspace: workspace.trim(), native, fresh: true }) }))),
          connected && !snapshot.items.length && h('div', { className: 'dshcb-empty' },
            h('h2', null, t('empty')), h('p', null, t('emptyHelp'))),
          connected && !snapshot.binding?.native && !snapshot.binding?.commandToolEnabled && h('p', { className: 'dshcb-note' }, t('commandNeedsNewThread')),
          h('div', { className: 'dshcb-feed', 'aria-label': t('panel') },
            snapshot?.items.map(item => item.kind === 'tool'
              ? h(ToolRow, { key: item.id, item, t, disabled, act })
              : h('div', { key: item.id, className: 'dshcb-message', 'data-user': item.kind === 'user' },
                h('span', { className: 'dshcb-speaker' }, t(item.kind === 'user' ? 'you' : 'panel')), item.text))))),
        (connected || notice) && h('footer', { className: 'dshcb-footer' },
          notice && h('div', { className: 'dshcb-error', role: 'alert' }, notice),
          connected && h('form', { onSubmit: event => { event.preventDefault(); void send(); } },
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
              snapshot.busy && button(t('stop'), { disabled: controlDisabled, onClick: () => act('stop') }),
              button(t('send'), { type: 'submit', disabled: disabled || snapshot.busy || !draft.trim() }, true)))));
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
