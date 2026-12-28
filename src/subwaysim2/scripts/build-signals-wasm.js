import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = fileURLToPath(new URL('../', import.meta.url));
const candidates = [
  process.env.SIGNALS_SIMULTR_SOURCE,
  resolve(appDir, '../../src/sustainablefactory/src/signals-simultr'),
  resolve(appDir, '../../src/signals-simultr'),
  resolve(appDir, '../../../signals-simultr')
].filter(Boolean);
const source = candidates.find((path) => existsSync(resolve(path, 'Cargo.toml')));

if (!source) {
  throw new Error('Cannot find signals-simultr/Cargo.toml. Set SIGNALS_SIMULTR_SOURCE to its directory or run git submodule update --init -- src/sustainablefactory from the repository root.');
}

const output = resolve(appDir, 'public/wasm/signals-simultr');
const result = spawnSync('wasm-pack', [
  'build', '--target', 'web', '--release', '--no-opt',
  '--out-dir', output, source, '--no-default-features', '--features', 'wasm'
], { stdio: 'inherit' });

if (result.error) throw result.error;
if (result.status !== 0) {
  process.exit(result.status ?? 1);
}
