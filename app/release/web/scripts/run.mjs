import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

await import('./sync-assets.mjs');
const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const astro = path.join(web, 'node_modules', 'astro', 'bin', 'astro.mjs');
const args = process.argv.slice(2);
if (args[0] === 'dev' || args[0] === 'preview') args.push('--port', '4321', '--host', '127.0.0.1');
const r = spawnSync(process.execPath, [astro, ...args], { cwd: web, stdio: 'inherit', env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' } });
process.exit(r.status ?? 1);
