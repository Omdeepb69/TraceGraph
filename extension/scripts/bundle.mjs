/** Copies the engine, webview and examples into `bundled/`, so the extension can be packaged alone. */
import { execFileSync } from 'node:child_process';
import { cpSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const extension = dirname(dirname(fileURLToPath(import.meta.url)));
const repository = dirname(extension);
const bundled = join(extension, 'bundled');

execFileSync('npm', ['run', 'bundle'], {
  cwd: join(repository, 'webview'),
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
rmSync(bundled, { recursive: true, force: true });
const withoutCaches = { recursive: true, filter: (source) => !source.includes('__pycache__') };
cpSync(join(repository, 'tracegraph_engine'), join(bundled, 'tracegraph_engine'), withoutCaches);
cpSync(join(repository, 'examples'), join(bundled, 'examples'), withoutCaches);
cpSync(join(repository, 'webview', 'dist', 'bundle'), join(bundled, 'webview'), { recursive: true });
