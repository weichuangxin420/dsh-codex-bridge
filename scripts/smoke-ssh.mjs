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
export const nativeTimeoutSeconds = 180;
export const nativeFile = 'dsh-native-file-smoke.txt';
export const nativeBefore = 'Existing file in the isolated workspace\n';
export const nativeAfter = 'Edited by a locally approved native Codex call\n';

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
  const turnId = 'smoke-turn';
  const send = frame => stdout.write(JSON.stringify(frame) + '\n');
  const notify = (method, params) => send({ method, params: { threadId, ...params } });
  const finish = text => {
    notify('item/completed', { turnId, item: { id: 'smoke-response', type: 'agentMessage', text } });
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
        case 'turn/start':
          send({ id, result: { turn: { id: turnId } } });
          notify('turn/started', { turn: { id: turnId } });
          if (desktop) {
            assert.deepEqual(params.environments, [{ environmentId, cwd: fileURLToPath(desktop.info.cwd) }]);
            await nativeTurn(desktop);
            finish(nativeMarker);
          } else {
            send({
              id: 'smoke-call', method: 'item/tool/call',
              params: { threadId, turnId, callId: 'smoke-call', tool: 'local_run_command', arguments: { command, timeoutSeconds } },
            });
          }
          break;
        case undefined: {
          assert.equal(id, 'smoke-call');
          assert.equal(result.success, true, result.contentItems?.[0]?.text?.slice(0, 400));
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
