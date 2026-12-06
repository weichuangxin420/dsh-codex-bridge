import assert from 'node:assert/strict';
import { once } from 'node:events';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocket } from 'ws';

export const marker = 'DSH_PACKAGE_SMOKE_OK';
export const markerFile = 'dsh-package-smoke.txt';
export const timeoutSeconds = 20;
export const nativeMarker = 'DSH_NATIVE_PACKAGE_SMOKE_OK';
export const nativeMarkerFile = 'dsh-native-command-smoke.txt';
export const nativeTimeoutSeconds = 1800;
export const nativeFile = 'dsh-native-file-smoke.txt';
export const nativeBefore = 'Existing file in the isolated workspace\n';
export const nativeAfter = 'Edited by a locally approved native Codex call\n';
export const inputTurn = 'Run the pipe input smoke';
export const terminalTurn = 'Start the recoverable terminal smoke';
export const serviceCheckTurn = 'Check the running terminal service';
export const longTurn = 'Run the long command smoke';
export const pipeReady = 'DSH_PIPE_READY';
export const terminalReady = 'DSH_TERMINAL_READY';
export const terminalReceived = 'DSH_TERMINAL_RECEIVED_fixture';
export const launchFile = 'dsh-terminal-launch-count.txt';
export const serviceFile = 'dsh-terminal-service.cjs';
export const serviceCheckFile = 'dsh-terminal-service-check.cjs';
export const servicePort = 'dsh-terminal-service-port.txt';
export const serviceChecked = 'DSH_SERVICE_CHECK_OK';
export const longReady = 'DSH_LONG_READY';
export const longFinished = 'DSH_LONG_FINISHED';
export const pipeCommand = process.platform === 'win32'
  ? "Write-Output '" + pipeReady + "'; Write-Output ('PIPE_ACK_' + [Console]::ReadLine())"
  : "printf '%s\\n' '" + pipeReady + "'; IFS= read -r value; printf 'PIPE_ACK_%s\\n' \"$value\"";
function runNodeFixture(file) {
  const windows = process.platform === 'win32';
  const escape = value => "'" + value.replaceAll("'", windows ? "''" : "'\"'\"'") + "'";
  return (windows ? '& ' : '') + escape(process.execPath) + ' ' + escape(file);
}
export const recoverableCommand = runNodeFixture(serviceFile);
export const serviceCheckCommand = runNodeFixture(serviceCheckFile);
export const longCommand = process.platform === 'win32'
  ? "Write-Output '" + longReady + "'; Start-Sleep -Seconds 185; Write-Output '" + longFinished + "'"
  : "printf '%s\\n' '" + longReady + "'; sleep 185; printf '%s\\n' '" + longFinished + "'";

function writeFixture(value, file) {
  return process.platform === 'win32'
    ? "Write-Output '" + value + "'; Start-Sleep -Seconds 1; Set-Content -LiteralPath '" + file + "' -Value '" + value + "'"
    : "printf '%s\\n' '" + value + "'; sleep 1; printf '%s\\n' '" + value + "' > '" + file + "'";
}

export const command = writeFixture(marker, markerFile);
export const nativeCommand = writeFixture(nativeMarker, nativeMarkerFile);

async function openDesktop({ execServerUrl, authBearerToken }, localPort) {
  assert.equal(execServerUrl, 'ws://127.0.0.1:' + localPort);
  assert.ok(typeof authBearerToken === 'string' && authBearerToken.length >= 32);
  const unauthenticated = new WebSocket(execServerUrl);
  unauthenticated.on('error', () => {});
  const denied = new Promise((resolve, reject) => {
    unauthenticated.once('unexpected-response', (_request, response) => {
      response.resume();
      resolve(response.statusCode);
    });
    unauthenticated.once('error', reject);
    unauthenticated.once('open', () => {
      unauthenticated.terminate();
      reject(new Error('The desktop accepted an unauthenticated peer.'));
    });
  });
  assert.equal(await denied, 403, 'Native executor requires the per-connection bearer');
  unauthenticated.terminate();

  const socket = new WebSocket(execServerUrl, { headers: { Authorization: 'Bearer ' + authBearerToken } });
  await once(socket, 'open');
  const pending = new Map();
  let nextRequest = 0;
  socket.once('close', () => {
    for (const { reject } of pending.values()) reject(new Error('Desktop executor disconnected.'));
  });
  socket.on('message', raw => {
    const { id, result, error } = JSON.parse(raw);
    const outstanding = pending.get(id);
    if (!outstanding) return;
    pending.delete(id);
    if (error) outstanding.reject(new Error(error.message));
    else outstanding.resolve(result);
  });
  const request = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextRequest;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }), error => {
      if (error) { pending.delete(id); reject(error); }
    });
  });
  const { environmentInfo } = await request('initialize');
  socket.send(JSON.stringify({ method: 'initialized', params: {} }));
  assert.deepEqual(await request('environment/info'), environmentInfo);
  return { info: environmentInfo, request, close: () => socket.terminate() };
}

async function nativeTurn({ info, request }) {
  const root = fileURLToPath(info.cwd);
  const file = pathToFileURL(path.join(root, nativeFile)).href;
  const outside = pathToFileURL(path.join(root, '..', 'outside-smoke.txt')).href;
  await assert.rejects(request('fs/readFile', { path: outside }));
  const read = async () => Buffer.from((await request('fs/readFile', { path: file })).dataBase64, 'base64').toString();
  assert.equal(await read(), nativeBefore);
  await request('fs/writeFile', { path: file, dataBase64: Buffer.from(nativeAfter).toString('base64') });
  assert.equal(await read(), nativeAfter);

  const processId = 'native-smoke-process';
  const argv = process.platform === 'win32'
    ? [info.shell.path, '-NoProfile', '-Command', nativeCommand]
    : [info.shell.path, '-lc', nativeCommand];
  assert.equal((await request('process/start', { processId, argv, cwd: info.cwd })).processId, processId);
  let afterSeq = 0;
  const stdout = [];
  for (;;) {
    const result = await request('process/read', { processId, afterSeq, waitMs: 500 });
    for (const { stream, chunk } of result.chunks) {
      if (stream === 'stdout') stdout.push(Buffer.from(chunk, 'base64'));
    }
    if (result.closed) {
      assert.equal(result.exitCode, 0, 'The desktop executor returned the actual process exit code');
      break;
    }
    afterSeq = result.nextSeq - 1;
  }
  assert.equal(Buffer.concat(stdout).toString().trim(), nativeMarker);
}

async function smokeProcess({ info, request }, processId, command, { tty = false, pipeStdin = false, until, afterOutput } = {}) {
  const argv = process.platform === 'win32'
    ? [info.shell.path, '-NoProfile', '-Command', command]
    : [info.shell.path, '-lc', command];
  assert.equal((await request('process/start', { processId, argv, cwd: info.cwd, tty, pipeStdin })).processId, processId);
  let afterSeq = 0;
  let output = '';
  let wrote = false;
  for (;;) {
    const result = await request('process/read', { processId, afterSeq, waitMs: 500 });
    for (const { chunk } of result.chunks) output += Buffer.from(chunk, 'base64').toString();
    if (until && output.includes(until)) return output;
    if (!wrote && afterOutput && output.includes(pipeReady)) {
      wrote = true;
      await afterOutput();
    }
    if (result.closed) {
      assert.equal(result.exitCode, 0, output);
      return output;
    }
    afterSeq = result.nextSeq - 1;
  }
}

async function serve(args) {
  const { stdin, stdout, stderr } = process;
  const forward = args.indexOf('-R');
  const localPort = forward < 0 ? undefined : /^127\.0\.0\.1:0:127\.0\.0\.1:(\d{1,5})$/u.exec(args[forward + 1])?.[1];
  if (args.includes('-G')) {
    assert.ok(localPort);
    stdout.write('remoteforward [127.0.0.1]:0 [127.0.0.1]:' + localPort + '\n');
    return;
  }
  if (localPort) stderr.write('Allocated port ' + localPort + ' for remote forward to 127.0.0.1:' + localPort + '\n');
  const threadId = 'smoke-thread';
  let turnId;
  let turnSequence = 0;
  const send = frame => stdout.write(JSON.stringify(frame) + '\n');
  const notify = (method, params) => send({ method, params: { threadId, ...params } });
  const finish = text => {
    notify('item/completed', { turnId, item: { id: 'smoke-response-' + turnId, type: 'agentMessage', text } });
    notify('turn/completed', { turn: { id: turnId, status: 'completed' } });
  };
  let desktop;
  let environmentId;
  try {
    for await (const line of createInterface({ input: stdin, crlfDelay: Infinity })) {
      const { id, method, params, result } = JSON.parse(line);
      switch (method) {
        case 'initialize':
          send({ id, result: {} });
          break;
        case 'initialized':
          break;
        case 'environment/add':
          assert.ok(localPort);
          environmentId = params.environmentId;
          desktop = await openDesktop(params, localPort);
          send({ id, result: {} });
          break;
        case 'environment/info':
          assert.equal(params.environmentId, environmentId);
          send({ id, result: { environmentInfo: desktop.info } });
          break;
        case 'thread/start':
          if (desktop) {
            assert.deepEqual(params.environments, [{ environmentId, cwd: fileURLToPath(desktop.info.cwd) }]);
            assert.equal(params.sandbox, 'workspace-write');
          } else {
            assert.ok(params.dynamicTools.some(({ name }) => name === 'local_run_command'), 'The new thread exposes local commands');
          }
          send({ id, result: { thread: { id: threadId } } });
          break;
        case 'thread/resume':
          assert.equal(params.threadId, threadId);
          send({ id, result: { thread: { id: threadId } } });
          break;
        case 'turn/start':
          turnId = 'smoke-turn-' + ++turnSequence;
          send({ id, result: { turn: { id: turnId } } });
          notify('turn/started', { turn: { id: turnId } });
          if (desktop) {
            assert.deepEqual(params.environments, [{ environmentId, cwd: fileURLToPath(desktop.info.cwd) }]);
            if (params.input[0].text === inputTurn) {
              const processId = 'native-pipe';
              const output = await smokeProcess(desktop, processId, pipeCommand, {
                pipeStdin: true,
                afterOutput: async () => {
                  const input = await desktop.request('process/write', {
                    processId, writeId: 'fixture-input', chunk: Buffer.from('fixture\n').toString('base64'),
                  });
                  assert.equal(input.status, 'accepted');
                },
              });
              assert.match(output, /PIPE_ACK_fixture/u);
              finish('PIPE_ACK_fixture');
            } else if (params.input[0].text === terminalTurn) {
              const output = await smokeProcess(desktop, 'native-recover', recoverableCommand, { tty: true, until: terminalReady });
              assert.ok(output.includes(terminalReady));
              finish(terminalReady);
            } else if (params.input[0].text === serviceCheckTurn) {
              const output = await smokeProcess(desktop, 'native-service-check', serviceCheckCommand);
              assert.ok(output.includes(serviceChecked));
              finish(serviceChecked);
            } else if (params.input[0].text === longTurn) {
              const output = await smokeProcess(desktop, 'native-long', longCommand);
              assert.ok(output.includes(longReady) && output.includes(longFinished));
              finish(longFinished);
            } else {
              await nativeTurn(desktop);
              finish(nativeMarker);
            }
          } else {
            send({
              id: 'smoke-call', method: 'item/tool/call',
              params: { threadId, turnId, callId: 'smoke-call', tool: 'local_run_command', arguments: { command, timeoutSeconds } },
            });
          }
          break;
        case undefined: {
          assert.equal(id, 'smoke-call');
          assert.equal(result.success, true);
          const output = JSON.parse(result.contentItems[0].text);
          assert.equal(output.stdout.trim(), marker);
          assert.equal(output.exitCode, 0);
          finish(marker);
          break;
        }
        default:
          assert.fail('Unexpected App Server method: ' + method);
      }
    }
  } finally {
    desktop?.close();
  }
}

if (process.env.BRIDGE_RUN_FIXTURE === '1') await serve(process.argv.slice(2));
