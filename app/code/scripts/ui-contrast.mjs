import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { freePort, startTestServer } from './ui-test/server.mjs';
import { CALM_KEYS } from './ui-test/shoot.mjs';
import { HIDE_TEXT, collectTexts, scoreTexts } from './ui-test/contrast-measure.mjs';
import { LOOKS, STEPS } from './ui-test/contrast-steps.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { values } = parseArgs({
  options: {
    rec: { type: 'string', default: 'diag' },
    look: { type: 'string', default: Object.keys(LOOKS).join(',') },
    step: { type: 'string' },
    out: { type: 'string' },
    shots: { type: 'boolean', default: false },
    settle: { type: 'string', default: '900' },
    help: { type: 'boolean', default: false },
  },
});
if (values.help) {
  console.log('npm run ui:contrast -- [--rec diag|real] [--look survival,survival-user,classic,glass] [--step name,...] [--out dir] [--shots]');
  process.exit(0);
}

const out = resolve(values.out ?? join(root, '..', '..', 'private', 'ui-contrast', new Date().toISOString().replace(/[:.]/g, '-')));
const looks = values.look.split(',').map((s) => s.trim()).filter((k) => LOOKS[k]);
const only = values.step ? new Set(values.step.split(',')) : null;
const steps = STEPS.filter((s) => !only || only.has(s.name));
const settle = Number(values.settle);
mkdirSync(out, { recursive: true });

const seed = ({ calm, look }) => {
  const get = Storage.prototype.getItem;
  Storage.prototype.getItem = function (k) {
    return /^pz_guide_seen_/.test(k) ? '1' : get.call(this, k);
  };
  if (sessionStorage.getItem('pz_ui_seeded')) return;
  sessionStorage.setItem('pz_ui_seeded', '1');
  for (const k of calm) localStorage.setItem(k, '1');
  localStorage.setItem('pz_language', 'en');
  localStorage.setItem('pz_ui_mode', 'advanced');
  localStorage.setItem('pz_appearance', JSON.stringify(look));
  localStorage.setItem('pz_look_chosen', '1');
};

const measure = async (page) => {
  const items = await page.evaluate(collectTexts);
  const hide = await page.addStyleTag({ content: HIDE_TEXT });
  await page.waitForTimeout(60);
  const png = (await page.screenshot()).toString('base64');
  await hide.evaluate((n) => n.remove());
  return page.evaluate(scoreTexts, [png, items]);
};

const auditLook = async (browser, url, name) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await context.addInitScript(seed, { calm: CALM_KEYS, look: LOOKS[name] });
  await context.route((u) => !/^(https?:\/\/(127\.0\.0\.1|localhost)[:/]|data:|blob:)/.test(u.href), (r) => r.abort());
  await context.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    const st = document.createElement('style');
    st.textContent = 'vite-error-overlay{display:none!important}';
    document.head.appendChild(st);
  }));
  const page = await context.newPage();
  await page.goto(`${url}?rec=${encodeURIComponent(values.rec)}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForSelector('[data-nav-order]', { timeout: 120000 });
  const kit = LOOKS[name].kit;
  if (kit) await page.waitForSelector(`html[data-kit-ready="${kit}"]`, { timeout: 60000 }).catch(() => console.log(`[${name}] kit not ready`));
  await page.keyboard.press('Shift');
  await page.waitForSelector('[data-object="loading"]', { state: 'detached', timeout: 120000 }).catch(() => undefined);
  await page.waitForTimeout(2000);
  const fails = [];
  let texts = 0;
  for (const step of steps) {
    try {
      await step.run(page);
    } catch (e) {
      console.log(`[${name}] ${step.name}: ${e?.message ?? e}`);
    }
    await page.waitForTimeout(settle);
    const res = await measure(page).catch((e) => (console.log(`[${name}] ${step.name} measure: ${e?.message ?? e}`), []));
    texts += res.length;
    for (const r of res) if (r.fail) fails.push({ step: step.name, ...r });
    if (values.shots || step.shot) await page.screenshot({ path: join(out, `${name}-${step.name}.png`) });
  }
  await context.close();
  return { look: name, texts, fails };
};

const key = (f) => `${f.path.split(' < ').slice(0, 3).join(' < ')} | ${f.fg} on ${f.bg}`;
const summarize = (r) => {
  const groups = new Map();
  for (const f of r.fails) {
    const k = key(f);
    const g = groups.get(k) ?? { key: k, n: 0, worst: 99, steps: new Set(), sample: f.text };
    g.n++;
    g.worst = Math.min(g.worst, f.ratio);
    g.steps.add(f.step);
    groups.set(k, g);
  }
  return [...groups.values()].sort((a, b) => a.worst - b.worst).map((g) => ({ ...g, steps: [...g.steps].join(',') }));
};

const start = async (tries = 5) => {
  try {
    return await startTestServer({ root, port: await freePort() });
  } catch (e) {
    if (tries <= 1 || !/EADDRINUSE|already in use/i.test(String(e?.message ?? e))) throw e;
    return start(tries - 1);
  }
};
const server = await start();
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--disable-component-update', '--disable-background-networking', '--no-first-run'] });
let code = 0;
const counts = {};
try {
  for (const name of looks) {
    const r = await auditLook(browser, server.url, name);
    const groups = summarize(r);
    counts[name] = { texts: r.texts, fails: r.fails.length, kinds: groups.length };
    writeFileSync(join(out, `contrast-${name}.json`), JSON.stringify({ ...counts[name], groups, fails: r.fails }, null, 2));
    const lines = groups.map((g) => `${String(g.worst).padStart(5)} x${g.n}  ${g.key}  "${g.sample}"  [${g.steps}]`);
    writeFileSync(join(out, `contrast-${name}.txt`), `${name}: ${r.fails.length} failing texts of ${r.texts}, ${groups.length} kinds\n\n${lines.join('\n')}\n`);
    console.log(`${name}: ${r.fails.length} failing of ${r.texts} (${groups.length} kinds)`);
  }
  writeFileSync(join(out, 'contrast-counts.json'), JSON.stringify(counts, null, 2));
  console.log(out);
} catch (e) {
  code = 1;
  console.error(e?.stack ?? e);
} finally {
  await browser.close().catch(() => undefined);
  await server.close();
}
process.exit(code);
