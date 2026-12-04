import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const sdkOutDir = path.join(distDir, '__desktop-sdk');

const npxBin = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const exportResult = spawnSync(
  npxBin,
  ['expo', 'export', '--platform', 'web', '--output-dir', 'dist', '--clear'],
  {
    cwd: rootDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  }
);

if (exportResult.status !== 0) {
  process.exit(exportResult.status ?? 1);
}

const indexPath = path.join(distDir, 'index.html');
if (!fs.existsSync(indexPath)) {
  console.error('Lỗi: Không tìm thấy dist/index.html sau khi chạy expo export.');
  process.exit(1);
}

fs.mkdirSync(sdkOutDir, { recursive: true });
for (const filename of ['firebase-app-compat.js', 'firebase-auth-compat.js']) {
  const srcPath = path.join(rootDir, 'node_modules', 'firebase', filename);
  if (!fs.existsSync(srcPath)) {
    console.error(`Lỗi: Thiếu ${srcPath}. Hãy chạy npm install trước.`);
    process.exit(1);
  }
  fs.copyFileSync(srcPath, path.join(sdkOutDir, filename));
}

console.log('Desktop web bundle & local Firebase compat SDK exported to dist/');
