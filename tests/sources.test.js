import assert from 'node:assert/strict';
import test from 'node:test';
import { mentionSources } from '../host/sources.js';

const workspace = '/work/project';

/** A fake App Server RPC that records calls and lets each test override one or more methods. */
function fakeRpc(overrides = {}) {
  const calls = [];
  return {
    calls,
    async request(method, params, timeout, options) {
      calls.push({ method, params, timeout, options });
      const override = overrides[method];
      if (override !== undefined) {
        if (override instanceof Error) throw override;
        return typeof override === 'function' ? override(params) : override;
      }
      if (method === 'fuzzyFileSearch') return { files: [] };
      if (method === 'skills/list') return { data: [] };
      if (method === 'app/installed') return { apps: [] };
      if (method === 'plugin/installed') return { marketplaces: [] };
      throw new Error('Unexpected request: ' + method);
    },
  };
}

test('an empty query returns nothing without asking the App Server', async () => {
  const rpc = fakeRpc();
  assert.deepEqual(await mentionSources(rpc, { workspace, query: '' }), { entries: [], partial: false });
  assert.deepEqual(await mentionSources(rpc, { workspace, query: '   ' }), { entries: [], partial: false });
  assert.deepEqual(await mentionSources(rpc, { workspace, query: undefined }), { entries: [], partial: false });
  assert.equal(rpc.calls.length, 0);
});

test('aggregates files, directories, skills, apps and plugins in kind order', async () => {
  const rpc = fakeRpc({
    fuzzyFileSearch: {
      files: [
        { file_name: 'bridge.js', path: '/work/project/host/bridge.js', match_type: 'file', score: 120 },
        { file_name: 'host', path: '/work/project/host', match_type: 'directory', score: 80 },
      ],
    },
    'skills/list': {
      data: [{
        cwd: workspace, errors: [], skills: [
          { name: 'deploy', description: 'Deploy the app', enabled: true, path: '/work/project/.codex/skills/deploy/SKILL.md', scope: 'project' },
        ],
      }],
    },
    'app/installed': { apps: [{ id: 'github', runtimeName: 'GitHub', enabled: true, callable: false }] },
    'plugin/installed': {
      marketplaces: [
        { name: 'official', plugins: [
          { id: 'reviewer', name: 'Reviewer', interface: { shortDescription: 'Code review' } },
        ] },
      ],
    },
  });
  const { entries, partial } = await mentionSources(rpc, { workspace, query: '  bridg  ' });
  assert.equal(partial, false);
  assert.deepEqual(entries, [
    { kind: 'file', name: 'bridge.js', path: 'host/bridge.js', insert: 'host/bridge.js', score: 120 },
    { kind: 'dir', name: 'host', path: 'host', insert: 'host/', score: 80 },
    { kind: 'skill', name: 'deploy', insert: '$deploy', description: 'Deploy the app' },
    { kind: 'plugin', name: 'Reviewer', insert: '@Reviewer', description: 'Code review' },
    { kind: 'app', name: 'GitHub', insert: '@GitHub' },
  ]);
  const called = Object.fromEntries(rpc.calls.map(call => [call.method, call]));
  assert.deepEqual(called.fuzzyFileSearch.params, { roots: [workspace], query: 'bridg' });
  assert.deepEqual(called['skills/list'].params, { cwds: [workspace] });
  assert.deepEqual(called['app/installed'].params, {});
  assert.deepEqual(called['plugin/installed'].params, { cwds: [workspace] });
});

test('converts absolute paths and rejects files outside the workspace', async () => {
  const rpc = fakeRpc({
    fuzzyFileSearch: {
      files: [
        { file_name: '../secret.js', path: '/work/secret.js', match_type: 'file', score: 10 },
        { file_name: '', path: 'src', match_type: 'file', score: 9 },
        { file_name: 'lib', path: 'lib/', match_type: 'directory', score: 8 },
        { file_name: '', path: workspace, match_type: 'directory', score: 7 },
        { file_name: 'deep.js', path: '/work/project/src/deep.js', match_type: 'file', score: 6 },
      ],
    },
  });
  const { entries } = await mentionSources(rpc, { workspace, query: 's' });
  assert.deepEqual(entries.map(entry => [entry.kind, entry.name, entry.path, entry.insert]), [
    ['file', 'src', 'src', 'src'],
    ['file', 'deep.js', 'src/deep.js', 'src/deep.js'],
    ['dir', 'lib', 'lib', 'lib/'],
  ]);
});

test('a failing source is skipped silently and marks the result partial', async () => {
  const rpc = fakeRpc({
    fuzzyFileSearch: {
      files: [{ file_name: 'a.js', path: 'a.js', match_type: 'file', score: 1 }],
    },
    'skills/list': new Error('skills unavailable'),
    'app/installed': new Error('apps unavailable'),
    'plugin/installed': new Error('plugins unavailable'),
  });
  const { entries, partial } = await mentionSources(rpc, { workspace, query: 'a' });
  assert.equal(partial, true);
  assert.deepEqual(entries, [{ kind: 'file', name: 'a.js', path: 'a.js', insert: 'a.js', score: 1 }]);
});

test('a failing fuzzy search still returns the remaining sources', async () => {
  const rpc = fakeRpc({
    fuzzyFileSearch: new Error('file search unavailable'),
    'app/installed': { apps: [{ id: 'github', name: 'GitHub' }] },
  });
  const { entries, partial } = await mentionSources(rpc, { workspace, query: 'git' });
  assert.equal(partial, true);
  assert.deepEqual(entries, [{ kind: 'app', name: 'GitHub', insert: '@GitHub' }]);
});

test('de-duplicates identical kind and name entries', async () => {
  const rpc = fakeRpc({
    fuzzyFileSearch: {
      files: [
        { file_name: 'a.js', path: 'src/a.js', match_type: 'file', score: 5 },
        { file_name: 'a.js', path: 'lib/a.js', match_type: 'file', score: 5 },
      ],
    },
    'plugin/installed': {
      marketplaces: [
        { name: 'first', plugins: [{ id: 'reviewer', name: 'reviewer' }] },
        { name: 'second', plugins: [{ id: 'reviewer', name: 'reviewer' }] },
      ],
    },
  });
  const { entries } = await mentionSources(rpc, { workspace, query: 'a' });
  assert.deepEqual(entries.map(entry => entry.kind + ':' + entry.name), ['file:a.js', 'plugin:reviewer']);
  assert.equal(entries[0].path, 'src/a.js');
});

test('sorts entries by kind and scores then caps the result at limit', async () => {
  const rpc = fakeRpc({
    fuzzyFileSearch: {
      files: [
        { file_name: 'z.js', path: 'z.js', match_type: 'file', score: 1 },
        { file_name: 'y.js', path: 'y.js', match_type: 'file', score: 9 },
      ],
    },
    'skills/list': { data: [{ cwd: workspace, errors: [], skills: [{ name: 'beta' }, { name: 'alpha' }] }] },
    'app/installed': { apps: [{ id: 'a', name: 'App A' }] },
  });
  const { entries } = await mentionSources(rpc, { workspace, query: 'x', limit: 3 });
  assert.deepEqual(entries.map(entry => entry.kind + ':' + entry.name), ['file:y.js', 'file:z.js', 'skill:alpha']);
});

test('flattens every marketplace and tolerates malformed payloads', async () => {
  const rpc = fakeRpc({
    fuzzyFileSearch: null,
    'skills/list': { data: [null, { skills: [null, { name: '' }, { name: 'ok' }] }] },
    'app/installed': { apps: 'not-an-array' },
    'plugin/installed': {
      marketplaces: [
        null,
        { name: 'broken', plugins: 'not-an-array' },
        { name: 'first', plugins: [{ id: 'alpha' }, { name: 'named' }] },
        { name: 'second', plugins: [{ id: 'beta', name: 'Beta' }] },
      ],
    },
  });
  const { entries, partial } = await mentionSources(rpc, { workspace, query: 'a' });
  assert.equal(partial, false);
  assert.deepEqual(entries.map(entry => entry.kind + ':' + entry.name), [
    'skill:ok', 'plugin:alpha', 'plugin:Beta', 'plugin:named',
  ]);
});

test('an aborted signal returns no entries without asking the App Server', async () => {
  const rpc = fakeRpc();
  const controller = new AbortController();
  controller.abort();
  assert.deepEqual(
    await mentionSources(rpc, { workspace, query: 'a', signal: controller.signal }),
    { entries: [], partial: false },
  );
  assert.equal(rpc.calls.length, 0);
});
