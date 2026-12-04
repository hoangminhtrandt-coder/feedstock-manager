import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const exportResult = spawnSync(
  process.execPath,
  [path.join(__dirname, 'export-desktop-web.mjs')],
  {
    cwd: rootDir,
    stdio: 'inherit',
  }
);

if (exportResult.status !== 0) {
  process.exit(exportResult.status ?? 1);
}

const electronBinary = require('electron');
const childEnv = { ...process.env };
delete childEnv.ELECTRON_RUN_AS_NODE;

const runResult = spawnSync(electronBinary, [path.join(rootDir, 'desktop', 'main.cjs')], {
  cwd: rootDir,
  env: childEnv,
  stdio: 'inherit',
});

process.exit(runResult.status ?? 0);
