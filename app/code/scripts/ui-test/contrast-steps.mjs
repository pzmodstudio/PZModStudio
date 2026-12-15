const REVEAL = 'pzms-help-reveal';

const reveal = (screen, sub) => async (page) => {
  await page.evaluate(([ev, s]) => window.dispatchEvent(new CustomEvent(ev, { detail: { screen: s } })), [REVEAL, screen]);
  if (!sub) return;
  await page.waitForTimeout(500);
  await page.evaluate(([ev, s, b]) => window.dispatchEvent(new CustomEvent(ev, { detail: { screen: s, sub: b } })), [REVEAL, screen, sub]);
};

const click = (sel) => async (page) => {
  const el = page.locator(sel).first();
  if (await el.count()) await el.click({ timeout: 3000 }).catch(() => undefined);
};

const rightClick = (sel) => async (page) => {
  const el = page.locator(sel).first();
  if (await el.count()) await el.click({ button: 'right', timeout: 3000 }).catch(() => undefined);
};

const hover = (sel) => async (page) => {
  const el = page.locator(sel).first();
  if (await el.count()) await el.hover({ timeout: 3000 }).catch(() => undefined);
  await page.waitForTimeout(700);
};

const scrollTo = (sel) => (page) => page.evaluate((s) => [...document.querySelectorAll(s)].at(-1)?.scrollIntoView({ block: 'center' }), sel);
const event = (name, detail) => (page) => page.evaluate(([n, d]) => window.dispatchEvent(new CustomEvent(n, { detail: d })), [name, detail]);
const closeAll = async (page) => {
  await page.keyboard.press('Escape').catch(() => undefined);
  await page.mouse.click(2, 2).catch(() => undefined);
};

const seq = (...fns) => async (page) => {
  for (const f of fns) {
    await f(page);
    await page.waitForTimeout(350);
  }
};

const HEALTH_TABS = ['problems', 'conflicts', 'security', 'audit', 'modtime', 'live', 'memory', 'boot', 'frames', 'disk'];
const SETTINGS_TABS = ['PATHS', 'ALERTS', 'APP', 'LOOK', 'ADVANCED', 'POLYFILLS', 'MCP'];
const MODULES = ['PROFILES', 'SAVES', 'MONITOR', 'WHATS_NEW', 'BROWSE', 'DOWNLOADS', 'MAPS', 'MERGER', 'SERVERS', 'DEVELOPER'];

export const STEPS = [
  { name: 'hub', run: reveal('HOME') },
  { name: 'hub-tooltip', run: seq(reveal('HOME'), hover('.hub-card [title], .hub-card button')) },
  { name: 'modlist', run: reveal('MOD_LIST') },
  { name: 'modlist-controls', run: seq(reveal('MOD_LIST'), click('[data-help="modlist.controls"]')), shot: true },
  { name: 'modlist-more', run: seq(closeAll, reveal('MOD_LIST', 'moreFilters')) },
  { name: 'modlist-select', run: seq(closeAll, click('[data-object="mod-filters"] select, [data-object="mod-filters"] [aria-haspopup]')) },
  { name: 'modlist-controls-filled', run: seq(closeAll, click('.pz-row .pz-row-name'), click('[data-help="modlist.controls"]')), shot: true },
  { name: 'modlist-menu', run: seq(closeAll, rightClick('.pz-row')) },
  { name: 'modlist-row', run: seq(closeAll, click('.pz-row .pz-row-name')) },
  { name: 'diagnostics', run: seq(closeAll, reveal('HEALTH', 'home')) },
  ...HEALTH_TABS.map((t) => ({ name: `diagnostics-${t}`, run: reveal('HEALTH', t), shot: t === 'problems' })),
  { name: 'diagnostics-do-now', run: seq(reveal('HEALTH', 'problems'), scrollTo('.pz-card[data-severity] .pz-btn')), shot: true },
  { name: 'diagnostics-folded', run: seq(reveal('HEALTH', 'problems'), scrollTo('.pz-card[data-severity]')) },
  ...MODULES.map((m) => ({ name: m.toLowerCase(), run: reveal(m) })),
  { name: 'module-menu', run: seq(rightClick('.pz-nav-item[aria-current="page"]')) },
  { name: 'module-look', run: seq(closeAll, rightClick('.pz-nav-item[aria-current="page"]'), click('.pz-menu-item:has-text("Look")')) },
  ...SETTINGS_TABS.map((t) => ({ name: `settings-${t.toLowerCase()}`, run: seq(closeAll, reveal('SETTINGS', t)) })),
  { name: 'dialog-folders', run: seq(closeAll, event('pzms-open-folder-map', null)), shot: true },
  { name: 'dialog-mod-kinds', run: seq(closeAll, event('pzms-open-mod-kinds', null)) },
  { name: 'dialog-welcome', run: seq(closeAll, event('pzms-show-welcome', null)) },
  { name: 'nav-tooltip', run: seq(closeAll, hover('.pz-nav-item:not([aria-current])')) },
  { name: 'wiki', run: seq(closeAll, event('pzms-help-page', 'folders')) },
  { name: 'toast-error', run: seq(closeAll, event('pzms-backend-error', { action: 'Contrast audit', message: 'A sample failure, to see the toast' })) },
  { name: 'toast-notice', run: seq(event('pzms-notice', 'A sample notice from the contrast audit')) },
];

export const LOOKS = {
  survival: { theme: 'survival', kit: 'survival' },
  'survival-user': {
    theme: 'survival',
    kit: 'survival',
    paperAs: 'glass',
    text: { size: 110, weight: 'normal', contrast: 'high', color: 'default', opacity: 100, line: 100 },
    textKinds: { 'kit-survival': { quiet: { color: '#cbd5e1' }, label: { color: '#cbd5e1' }, body: { color: '#e2e8f0' } } },
  },
  classic: { theme: 'classic', kit: '' },
  glass: { theme: 'survival', kit: '' },
};
