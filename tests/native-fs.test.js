import assert from 'node:assert/strict';
import { link, mkdir, mkdtemp, readFile, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { createNativeFileSystem, resolveNativePath } from '../host/native-fs.js';

const uri = name => pathToFileURL(name).href;
const data = text => Buffer.from(text).toString('base64');

async function fixture(t, approve = assert.fail) {
  const home = await realpath(await mkdtemp(path.join(tmpdir(), 'dsh-native-fs-')));
  t.after(() => rm(home, { recursive: true, force: true }));
  const root = path.join(home, '项目 with spaces');
  await mkdir(root);
  const native = createNativeFileSystem({ root, approve });
  const call = (method, name, params = {}, signal = new AbortController().signal) =>
    native(method, { path: uri(path.join(root, name)), ...params }, signal);
  return { home, root, call };
}

test('speaks the executor filesystem protocol without exposing blocked entries', async t => {
  const { root, call } = await fixture(t);
  const contents = '\uFEFF本机文件 🐈\r\n第二行';
  await mkdir(path.join(root, 'src'));
  await writeFile(path.join(root, 'src', '笔记 100%.txt'), contents);
  await writeFile(path.join(root, '.env.local'), 'private');

  assert.equal(await resolveNativePath(root, uri(path.join(root, 'src')), { directory: true }), path.join(root, 'src'));
  assert.deepEqual(await call('fs/canonicalize', 'src'), { path: uri(path.join(root, 'src')) });
  assert.deepEqual(await call('fs/readDirectory', '.'), { entries: [{ fileName: 'src', isDirectory: true, isFile: false }] });
  assert.deepEqual(await call('fs/readFile', 'src/笔记 100%.txt'), { dataBase64: data(contents) });
  const metadata = await call('fs/getMetadata', 'src/笔记 100%.txt');
  assert.equal(metadata.isDirectory, false);
  assert.equal(metadata.isFile, true);
  assert.equal(metadata.isSymlink, false);
  assert.equal(metadata.size, Buffer.byteLength(contents));
  assert.ok(Number.isInteger(metadata.modifiedAtMs));
  await assert.rejects(call('fs/readFile', 'missing'), { rpcCode: -32004 });
  await assert.rejects(call('fs/readFile', '.env.local'), { rpcCode: -32600 });
});

test('requires local approval with exact bytes represented in the text preview', async t => {
  const pending = [];
  const before = '\uFEFForiginal\r\nline two\r\n';
  const after = '  新内容\r\n\tand indentation\r\n';
  const { root, call } = await fixture(t, async op => {
    pending.push({ path: op.path, change: op.change });
    if (op.change.action === 'write' && op.change.before !== undefined) {
      assert.equal(await readFile(path.join(root, 'file.txt'), 'utf8'), before);
    }
    return op.execute();
  });
  await writeFile(path.join(root, 'file.txt'), before);

  assert.deepEqual(await call('fs/writeFile', 'file.txt', { dataBase64: data(after) }), {});
  assert.equal(await readFile(path.join(root, 'file.txt'), 'utf8'), after);
  assert.deepEqual(await call('fs/remove', 'file.txt'), {});
  await assert.rejects(readFile(path.join(root, 'file.txt')), { code: 'ENOENT' });
  await assert.rejects(call('fs/writeFile', 'nested/src/new.txt', { dataBase64: data('created') }), { rpcCode: -32004 });
  assert.deepEqual(await call('fs/createDirectory', 'nested/src', { recursive: true }), {});
  assert.deepEqual(await call('fs/writeFile', 'nested/src/new.txt', { dataBase64: data('created') }), {});
  assert.equal(await readFile(path.join(root, 'nested', 'src', 'new.txt'), 'utf8'), 'created');
  assert.deepEqual(pending, [
    { path: 'file.txt', change: { action: 'write', before, after } },
    { path: 'file.txt', change: { action: 'remove', before: after } },
    { path: 'nested/src', change: { action: 'mkdir' } },
    { path: 'nested/src/new.txt', change: { action: 'write', after: 'created' } },
  ]);
});

test('an unapproved, canceled or changed target is left alone', async t => {
  const controller = new AbortController();
  let decision = 'deny';
  const { root, call } = await fixture(t, async op => {
    if (decision === 'deny') throw Object.assign(new Error('Denied by user'), { rpcCode: -32600 });
    if (decision === 'cancel') {
      queueMicrotask(() => controller.abort());
      return op.execute(controller.signal);
    }
    if (decision === 'edit') await writeFile(path.join(root, 'file.txt'), 'concurrent edit');
    if (decision === 'replace-directory') {
      await rename(path.join(root, 'dir'), path.join(root, 'original-dir'));
      await mkdir(path.join(root, 'dir'));
    }
    return op.execute();
  });
  await writeFile(path.join(root, 'file.txt'), 'original');
  await assert.rejects(call('fs/writeFile', 'file.txt', { dataBase64: data('replacement') }), { rpcCode: -32600 });
  assert.equal(await readFile(path.join(root, 'file.txt'), 'utf8'), 'original');

  decision = 'cancel';
  await assert.rejects(call('fs/remove', 'file.txt'), { name: 'AbortError' });
  assert.equal(await readFile(path.join(root, 'file.txt'), 'utf8'), 'original');

  decision = 'edit';
  await assert.rejects(call('fs/writeFile', 'file.txt', { dataBase64: data('replacement') }), { rpcCode: -32600 });
  assert.equal(await readFile(path.join(root, 'file.txt'), 'utf8'), 'concurrent edit');

  decision = 'replace-directory';
  await mkdir(path.join(root, 'dir'));
  await assert.rejects(call('fs/writeFile', 'dir/file.txt', { dataBase64: data('new') }), { rpcCode: -32600 });
  await assert.rejects(readFile(path.join(root, 'dir', 'file.txt')), { code: 'ENOENT' });
});

test('refuses escapes, nonlocal URIs, links, recursive removal and nonpreviewable text', async t => {
  const { home, root, call } = await fixture(t);
  const external = path.join(home, 'outside');
  await mkdir(external);
  await writeFile(path.join(external, 'private.txt'), 'private');
  await symlink(external, path.join(root, 'junction'), process.platform === 'win32' ? 'junction' : 'dir');
  await link(path.join(external, 'private.txt'), path.join(root, 'hardlink.txt'));
  assert.equal(await readFile(path.join(external, 'private.txt'), 'utf8'), 'private');
  for (const candidate of [
    uri(path.join(external, 'private.txt')),
    uri(path.join(root, 'junction', 'private.txt')),
    uri(path.join(root, 'hardlink.txt')),
    uri(root) + '/%2e%2E/outside/private.txt',
  ]) {
    await assert.rejects(call('fs/readFile', '.', { path: candidate }), { rpcCode: -32600 });
  }
  for (const candidate of ['file://host/project', 'https://example.com/path', uri(root) + '/file%2fetc']) {
    await assert.rejects(call('fs/readFile', '.', { path: candidate }), { rpcCode: -32602 });
  }
  await assert.rejects(call('fs/remove', '.', { recursive: true }), { rpcCode: -32600 });
  await assert.rejects(call('fs/writeFile', 'new.txt', { dataBase64: 'a===' }), { rpcCode: -32602 });
  await assert.rejects(call('fs/writeFile', 'new.txt', { dataBase64: data('null\u0000byte') }), { rpcCode: -32600 });
  await assert.rejects(call('fs/writeFile', 'new.txt', { dataBase64: data('x'.repeat(512 * 1024 + 1)) }), { rpcCode: -32602 });
  await assert.rejects(call('fs/copy', 'unknown'), { rpcCode: -32601 });
});

test('supports reading and writing UTF-8 files larger than 64 KiB up to 512 KiB', async t => {
  const { root, call } = await fixture(t, async op => op.execute());
  const payload = 'line-content-0123456789\n'.repeat(6000); // ~144 KiB
  assert.ok(Buffer.byteLength(payload) > 64 * 1024 && Buffer.byteLength(payload) <= 512 * 1024);
  assert.deepEqual(await call('fs/writeFile', 'large.txt', { dataBase64: data(payload) }), {});
  assert.equal(await readFile(path.join(root, 'large.txt'), 'utf8'), payload);
  assert.deepEqual(await call('fs/readFile', 'large.txt'), { dataBase64: data(payload) });
});
