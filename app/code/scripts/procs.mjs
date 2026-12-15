import { execFileSync } from 'node:child_process';

const clean = process.argv.includes('--clean');
const minAge = Number((process.argv.find((a) => a.startsWith('--older=')) ?? '--older=30').split('=')[1]) * 60000;

const NAMES = ['node.exe', 'msedge.exe', 'msedgewebview2.exe', 'pz-mod-studio.exe', 'esbuild.exe', 'ffmpeg.exe', 'cargo.exe'];
const NEVER = /^"?[^"]*(Project-Zomboid-Mod-Studio\.exe|ProjectZomboid\d*\.exe|steam\.exe)/i;
const TEST = /headless|ui:shot|ui:record|vite/;
const DAY_MS = 12 * 60 * 60000;

const ps = `Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,CommandLine,@{n='Start';e={$_.CreationDate.ToString('o')}} | ConvertTo-Json -Compress`;
const all = JSON.parse(execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8', maxBuffer: 64 << 20 }));
const alive = new Set(all.map((p) => p.ProcessId));
const byId = new Map(all.map((p) => [p.ProcessId, p]));

const owner = (cmd) => {
  if (/--headless/.test(cmd) && /--type=/.test(cmd)) return null;
  if (/--headless/.test(cmd)) return /pzkf|PZ Kit Forge/i.test(cmd) ? 'forge: headless edge' : 'test: headless edge';
  if (/pz-ui-record-webview|test-recordings/.test(cmd)) return 'studio: ui:record webview';
  if (/vite.*--port 14(3\d|4\d)/.test(cmd)) return 'studio: ui:shot vite';
  if (/vite/.test(cmd)) return 'vite';
  if (/target\\debug\\pz-mod-studio/.test(cmd)) return 'studio: dev app';
  if (/tauri dev|tauri\.js dev/.test(cmd)) return 'studio: tauri dev';
  if (/ffmpeg/.test(cmd)) return 'ffmpeg';
  return null;
};

const rootAlive = (p) => {
  let cur = p;
  for (let i = 0; i < 12 && cur; i++) {
    if (!alive.has(cur.ParentProcessId)) return false;
    const parent = byId.get(cur.ParentProcessId);
    if (!parent || !NAMES.includes(parent.Name.toLowerCase()) || parent.Name.toLowerCase() === 'msedge.exe' && !/--headless/.test(parent.CommandLine ?? '')) return true;
    cur = parent;
  }
  return true;
};

const now = Date.now();
const rows = all
  .filter((p) => NAMES.includes(p.Name.toLowerCase()) && p.CommandLine && !NEVER.test(p.CommandLine))
  .map((p) => ({ p, who: owner(p.CommandLine) }))
  .filter((r) => r.who)
  .map(({ p, who }) => ({ id: p.ProcessId, who, min: Math.round((now - Date.parse(p.Start)) / 60000), orphan: !rootAlive(p) }));

for (const r of rows) console.log(`${String(r.id).padStart(6)}  ${String(r.min).padStart(5)} min  ${r.orphan ? 'ORPHAN' : 'in use'}  ${r.who}`);
const stale = rows.filter((r) => (r.orphan && r.min * 60000 >= minAge) || (TEST.test(r.who) && r.min * 60000 >= DAY_MS));
console.log(`${rows.length} tracked, ${stale.length} stale (orphaned ${minAge / 60000}+ min, or a test process 12+ h old)`);
if (clean) {
  for (const r of stale) {
    try {
      execFileSync('taskkill', ['/pid', String(r.id), '/t', '/f'], { stdio: 'ignore' });
      console.log(`closed ${r.id} (${r.who})`);
    } catch {
      console.log(`gone ${r.id}`);
    }
  }
}
