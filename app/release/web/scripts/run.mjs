import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

await import('./sync-assets.mjs');
const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const astro = path.join(web, 'node_modules', 'astro', 'bin', 'astro.mjs');
const args = process.argv.slice(2);
const pages = args[0] === 'pages';
if (pages) {
  args[0] = 'build';
  process.env.WEB_BASE = '/PZModStudio/';
  process.env.WEB_SITE = 'https://pzmodstudio.github.io';
  process.env.WEB_PAGES = '1';
}
if (args[0] === 'dev' || args[0] === 'preview') args.push('--port', '4321', '--host', '127.0.0.1');
const r = spawnSync(process.execPath, [astro, ...args], { cwd: web, stdio: 'inherit', env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' } });
if (r.status !== 0) process.exit(r.status ?? 1);
if (pages) {
  const fs = await import('node:fs');
  fs.writeFileSync(path.join(web, 'dist-pages', '.nojekyll'), '');
  await import('./verify-web.mjs');
}
