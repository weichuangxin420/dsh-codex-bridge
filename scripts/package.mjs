import { existsSync, mkdirSync, renameSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const target = process.argv[2];
if (target !== 'windows' && target !== 'macos') {
  throw new Error('Usage: npm run bundle -- windows|macos');
}
const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run this command through npm.');
const root = fileURLToPath(new URL('../', import.meta.url));
if (!existsSync(path.join(root, 'node_modules', 'ws', 'package.json'))) {
  throw new Error('Run npm ci before bundling so the archive includes the WebSocket dependency.');
}
const out = path.join(root, 'dist');
mkdirSync(out, { recursive: true });
const result = spawnSync(process.execPath, [npm, 'pack', '--json', '--pack-destination', out], {
  cwd: root, encoding: 'utf8', windowsHide: true,
});
if (result.error) throw result.error;
if (result.status !== 0) throw new Error(result.stderr || 'npm pack failed.');
const [packageInfo] = JSON.parse(result.stdout);
const name = packageInfo.filename.replace(/\.tgz$/, '-' + target + '.tgz');
renameSync(path.join(out, packageInfo.filename), path.join(out, name));
console.log(path.join(out, name));
