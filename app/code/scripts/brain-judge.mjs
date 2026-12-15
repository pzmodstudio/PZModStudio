import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const manifest = path.join(here, '..', 'src-tauri', 'Cargo.toml');
const args = process.argv.slice(2);
const env = { ...process.env };

if (args.includes('--tune')) env.BRAIN_JUDGE_SET = 'tune';
else if (args.includes('--held')) env.BRAIN_JUDGE_SET = 'held';
else env.BRAIN_JUDGE_WRITE = '1';
if (args.includes('--show')) env.BRAIN_JUDGE_SHOW = '1';

const run = spawnSync('cargo', ['test', '--manifest-path', manifest, '--lib', 'brain_judge', '--', '--nocapture'], { stdio: 'inherit', env });
process.exit(run.status ?? 1);
