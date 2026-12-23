import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { startVideo } from './video.mjs';

export const MODULES = {
  hub: 'HOME',
  home: 'HOME',
  mods: 'MOD_LIST',
  modlist: 'MOD_LIST',
  diagnostics: 'HEALTH',
  health: 'HEALTH',
  browse: 'BROWSE',
  downloads: 'DOWNLOADS',
  servers: 'SERVERS',
  profiles: 'PROFILES',
  saves: 'SAVES',
  whatsnew: 'WHATS_NEW',
  maps: 'MAPS',
  merger: 'MERGER',
  monitor: 'MONITOR',
  developer: 'DEVELOPER',
  settings: 'SETTINGS',
};

const REVEAL_EVENT = 'pzms-help-reveal';
const LOCAL = /^(https?:\/\/(127\.0\.0\.1|localhost)[:/]|data:|blob:)/;

export const CALM_KEYS = ['pz_tour_done', 'pz_welcome_done', 'pz_tour_offer_done', 'pz_simple_offer_done', 'pz_dev_moved_note_seen', 'pz_ui_mode_chosen'];

const seedStorage = ({ kit, theme, fresh, view, calmKeys, language, storage }) => {
  if (!fresh) {
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (k) {
      return /^pz_guide_seen_/.test(k) ? '1' : get.call(this, k);
    };
  }
  if (sessionStorage.getItem('pz_ui_seeded')) return;
  sessionStorage.setItem('pz_ui_seeded', '1');
  if (!fresh) for (const k of calmKeys) localStorage.setItem(k, '1');
  if (language) localStorage.setItem('pz_language', language);
  if (view) localStorage.setItem('pz_ui_mode', view === 'simple' ? 'simple' : 'advanced');
  const look = { theme: theme || 'survival', kit: kit && kit !== 'none' ? kit : '' };
  if (look.kit) look.theme = 'survival';
  localStorage.setItem('pz_appearance', JSON.stringify(look));
  localStorage.setItem('pz_look_chosen', '1');
  for (const [k, v] of Object.entries(storage ?? {})) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
};

export const goModule = async (page, step) => {
  const m = /^key:(.+)$/i.exec(step);
  if (m) return page.keyboard.press(m[1].replace(/ctrl/i, 'Control'));
  const [name, sub] = step.split('.');
  const tab = MODULES[name.toLowerCase()] ?? name.toUpperCase();
  await page.evaluate(([ev, screen]) => window.dispatchEvent(new CustomEvent(ev, { detail: { screen } })), [REVEAL_EVENT, tab]);
  if (!sub) return;
  await page.waitForTimeout(400);
  await page.evaluate(([ev, screen, s]) => window.dispatchEvent(new CustomEvent(ev, { detail: { screen, sub: s } })), [REVEAL_EVENT, tab, sub.toUpperCase()]);
};

export const launchBrowser = () => chromium.launch({ channel: 'msedge', headless: true, args: ['--disable-component-update', '--disable-background-networking', '--no-first-run'] });

export const openPage = async (browser, opts, report) => {
  const { url, rec, kit, theme, fresh, view, language, online, out, video, width, height, settleMs, timeoutMs, storage } = opts;
  const label = kit && kit !== 'none' ? kit : theme || 'nokit';
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await context.addInitScript(seedStorage, { kit, theme, fresh: !!fresh, view: fresh ? view : view || 'complete', calmKeys: CALM_KEYS, language, storage });
  for (const { script, arg } of opts.initScripts ?? []) await context.addInitScript(script, arg);
  if (!online) await context.route((u) => !LOCAL.test(u.href), (r) => r.abort());
  await context.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    const st = document.createElement('style');
    st.textContent = 'vite-error-overlay{display:none!important}';
    document.head.appendChild(st);
  }));
  const page = await context.newPage();
  page.on('pageerror', (e) => report.errors.push(String(e?.stack ?? e?.message ?? e)));
  page.on('console', (m) => {
    if (m.type() === 'error') report.errors.push(m.text());
  });
  const rec$ = video ? await startVideo(page, out) : null;
  await page.goto(`${url}?rec=${encodeURIComponent(rec)}`, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
  await page.waitForSelector('[data-nav-order]', { timeout: timeoutMs }).catch(async (e) => {
    await page.screenshot({ path: join(out, `error-${label}.png`) }).catch(() => undefined);
    writeFileSync(join(out, `report-${label}.json`), JSON.stringify({ ...report, missing: await page.evaluate(() => window.__pzTestMode?.missing ?? []) }, null, 2));
    throw e;
  });
  if (kit && kit !== 'none') await page.waitForSelector(`html[data-kit-ready="${kit}"]`, { timeout: timeoutMs }).catch(() => report.errors.push(`kit ${kit} did not become ready`));
  if (!fresh) await page.keyboard.press('Shift');
  await page.waitForSelector('[data-object="loading"]', { state: 'detached', timeout: timeoutMs }).catch(() => report.errors.push('splash did not leave'));
  await page.waitForTimeout(settleMs);
  return { context, page, rec$ };
};

export const shoot = async (opts) => {
  const { modules, out, settleMs } = opts;
  mkdirSync(out, { recursive: true });
  const label = opts.kit && opts.kit !== 'none' ? opts.kit : opts.theme || 'nokit';
  const browser = await launchBrowser();
  const report = { rec: opts.rec, kit: label, url: opts.url, shots: [], errors: [], missing: [], video: null };
  try {
    const { context, page, rec$ } = await openPage(browser, opts, report);
    for (const step of modules) {
      await goModule(page, step);
      await page.waitForTimeout(settleMs);
      const file = join(out, `${step.replace(/[^\w-]+/g, '_')}-${label}.png`);
      await page.screenshot({ path: file });
      report.shots.push(file);
    }
    report.missing = await page.evaluate(() => window.__pzTestMode?.missing ?? []);
    if (rec$) report.video = await rec$.stop(`video-${label}`);
    await context.close();
  } finally {
    await browser.close();
  }
  writeFileSync(join(out, `report-${label}.json`), JSON.stringify(report, null, 2));
  return report;
};
