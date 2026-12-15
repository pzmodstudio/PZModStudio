import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, openSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { freePort } from './ui-test/server.mjs';
import { CALM_KEYS, goModule } from './ui-test/shoot.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = resolve(root, '..', '..');
const ALL = ['hub', 'profiles', 'mods', 'browse', 'downloads', 'saves', 'diagnostics', 'maps', 'merger', 'servers', 'whatsnew', 'monitor', 'developer', 'settings'];

const { values } = parseArgs({
  options: {
    name: { type: 'string', default: 'real' },
    module: { type: 'string', multiple: true },
    lang: { type: 'string', default: 'es' },
    quiet: { type: 'string', default: '2500' },
    max: { type: 'string', default: '180000' },
    timeout: { type: 'string', default: '900000' },
    help: { type: 'boolean', default: false },
  },
});

if (values.help) {
  console.log('npm run ui:record -- --name <recording> [--module hub,mods,...] [--lang es] [--quiet ms] [--max ms per screen] [--timeout ms]');
  process.exit(0);
}

const list = (v) => (v ?? []).flatMap((x) => x.split(',')).map((x) => x.trim()).filter(Boolean);
const modules = list(values.module).length ? list(values.module) : ALL;
const timeout = Number(values.timeout);
const dir = join(repo, 'private', 'test-recordings');
mkdirSync(dir, { recursive: true });
const log = openSync(join(dir, `${values.name}.log`), 'w');
const port = await freePort();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const settle = async (page) => {
  const end = Date.now() + Number(values.max);
  let last = -1;
  let since = Date.now();
  while (Date.now() < end) {
    await sleep(300);
    const [busy, count] = await page.evaluate(() => [window.__pzRecorder.pending(), window.__pzRecorder.count()]);
    if (busy > 0 || count !== last) {
      last = count;
      since = Date.now();
    } else if (Date.now() - since >= Number(values.quiet)) return true;
  }
  return false;
};

const child = spawn('npm run tauri dev', {
  cwd: root,
  shell: true,
  windowsHide: true,
  stdio: ['ignore', log, log],
  env: {
    ...process.env,
    VITE_UI_RECORD: values.name,
    PZ_UI_BACKGROUND: '1',
    WEBVIEW2_USER_DATA_FOLDER: join(tmpdir(), 'pz-ui-record-webview'),
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`,
  },
});
const stopApp = () => {
  spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f']);
  spawnSync('taskkill', ['/im', 'pz-mod-studio.exe', '/t', '/f']);
};

const appPage = async (deadline) => {
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`tauri dev exited (${child.exitCode}), see ${values.name}.log`);
    const ok = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.ok, () => false);
    if (ok) {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
      const page = browser.contexts().flatMap((c) => c.pages()).find((p) => /localhost:1420/.test(p.url()));
      if (page) return { browser, page };
      await browser.close();
    }
    await sleep(1000);
  }
  throw new Error('the app did not open in time');
};

const calm = async (page) => {
  const ready = await page.evaluate(([keys, lang]) => {
    const done = localStorage.getItem('pz_ui_record_seeded') === '1' && localStorage.getItem('pz_language') === lang;
    for (const k of keys) localStorage.setItem(k, '1');
    localStorage.setItem('pz_language', lang);
    localStorage.setItem('pz_ui_record_seeded', '1');
    return done;
  }, [CALM_KEYS, values.lang]);
  if (!ready) await page.reload({ waitUntil: 'domcontentloaded' });
};

let failed = false;
try {
  const started = Date.now();
  const { browser, page } = await appPage(started + timeout);
  console.log(`app up in ${Math.round((Date.now() - started) / 1000)} s`);
  await page.waitForSelector('[data-nav-order]', { timeout });
  await calm(page);
  await page.waitForSelector('[data-nav-order]', { timeout });
  await page.keyboard.press('Shift');
  await page.waitForSelector('[data-object="loading"]', { state: 'detached', timeout: 60000 }).catch(() => undefined);
  await settle(page);
  for (const step of modules) {
    const t = Date.now();
    await goModule(page, step);
    const quiet = await settle(page);
    console.log(`${step} ${((Date.now() - t) / 1000).toFixed(1)} s${quiet ? '' : ' (still busy)'}`);
  }
  console.log(await page.evaluate(() => window.__pzRecorder.save()));
  await browser.close();
} catch (e) {
  failed = true;
  console.error(e?.message ?? e);
} finally {
  stopApp();
}
process.exit(failed ? 1 : 0);
