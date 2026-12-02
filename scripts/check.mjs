import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml');
assert.equal(manifest.dsh.client.platform, 'web');
const patch = readFileSync(path.join(root, manifest.dsh.bundle.patch), 'utf8');
assert.ok(patch.includes('name: ' + manifest.name), 'Bundle patch mounts the package');
assert.ok(readFileSync(path.join(root, manifest.exports['./client']), 'utf8').includes("id: '" + manifest.name + "'"));
for (const file of ['client.js', ...readdirSync(path.join(root, 'host')).map(name => path.join('host', name))]) {
  const result = spawnSync(process.execPath, ['--check', path.join(root, file)], { stdio: 'inherit' });
  if (result.error) throw result.error;
  assert.equal(result.status, 0);
}
console.log('Plugin manifest and JavaScript syntax passed.');
