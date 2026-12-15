import { setKitSounds } from '../services/uiSound';
import { KIT_VAR_KEYS, KitId, KitManifest, KitTheme, kitDeviceNames, kitOption, kitVars, kitsSupported, parseKitManifest } from './kits';
import { HUB_DEVICES } from './deviceFrames';
import { unwatchKitFrames, watchKitFrames } from './kitFrames';

/**
 * The DOM side of the kit looks: loads the chosen kit's tokens.css + kit.css (one kit at a time),
 * puts `data-kit` and its recolour attribute on <html>, its palette as inline variables, draws its
 * 9-slice border (the recipe's runtime function, frame-border.js) and inlines its icons. Only once
 * all that is in place does <html> get `data-kit-ready`, which is what the app's kit styling
 * (theme/kits.css) keys on: until then, or when anything fails, the current look stays.
 */

export const KIT_EVENT = 'pzms-kit-changed';
const base = () => {
  const b = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  return b.endsWith('/') ? b : `${b}/`;
};
export const kitUrl = (path: string) => `${base()}kits/${path}`;

let manifestP: Promise<KitManifest> | null = null;
/** public/kits/manifest.json, fetched once. */
export const loadKitManifest = (): Promise<KitManifest> => {
  if (!manifestP) {
    manifestP = fetch(kitUrl('manifest.json'))
      .then((r) => (r.ok ? r.json() : null))
      .then(parseKitManifest)
      .catch(() => parseKitManifest(null));
  }
  return manifestP;
};

export interface KitState {
  /** The kit drawn now (null = none). */
  theme: KitTheme | null;
  option: string | null;
  /** Its icons are inlined in the page (KitIcon draws them; Lucide otherwise). */
  icons: boolean;
}
let state: KitState = { theme: null, option: null, icons: false };
export const currentKit = (): KitState => state;

const announce = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent<KitState>(KIT_EVENT, { detail: state }));
};

const LINK_IDS = { tokens: 'pz-kit-tokens', kit: 'pz-kit-css' } as const;
const ICONS_ID = 'pz-kit-icons';
let recolourAttrs: string[] = [];
let seq = 0;

const loadLink = (id: string, href: string): Promise<HTMLLinkElement> =>
  new Promise((resolve, reject) => {
    const old = document.getElementById(id) as HTMLLinkElement | null;
    if (old && old.getAttribute('href') === href && old.dataset.loaded === '1') return resolve(old);
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.dataset.kitPending = '1';
    link.onload = () => {
      link.dataset.loaded = '1';
      resolve(link);
    };
    link.onerror = () => {
      link.remove();
      reject(new Error(`kit stylesheet ${href} did not load`));
    };
    document.head.appendChild(link);
  });

/** Swaps the pending links in (the old kit's go), so only one kit's CSS is ever active. */
const commitLinks = (links: HTMLLinkElement[]) => {
  for (const [i, id] of [LINK_IDS.tokens, LINK_IDS.kit].entries()) {
    const old = document.getElementById(id);
    if (old && old !== links[i]) old.remove();
    links[i].id = id;
    delete links[i].dataset.kitPending;
  }
};

const removeLinks = () => {
  for (const id of Object.values(LINK_IDS)) document.getElementById(id)?.remove();
  document.querySelectorAll('link[data-kit-pending]').forEach((l) => l.remove());
};

/** A token's colour as "rgb(r,g,b)", read the way the page draws it (relative colours resolved). */
const tokenReader = () => {
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
  document.body.appendChild(probe);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const read = (name: string) => {
    probe.style.color = `var(${name}, #000)`;
    const c = getComputedStyle(probe).color;
    if (!ctx) return c;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000';
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return `rgb(${r},${g},${b})`;
  };
  return { read, done: () => probe.remove() };
};
const svgUrl = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

const frameVarsSet = new Set<string>();
/** Runs the kit's border function (it bakes the colours in, so it runs again on a recolour). */
const drawFrame = async (t: KitTheme, root: HTMLElement) => {
  for (const k of frameVarsSet) root.style.removeProperty(k);
  frameVarsSet.clear();
  if (!t.frameBorder || !t.nineSlice) return;
  const mod = (await import(/* @vite-ignore */ kitUrl(`${t.key}/${t.frameBorder}`))) as { default?: (tok: (n: string) => string, url: (s: string) => string) => Record<string, string> };
  if (typeof mod.default !== 'function') return;
  const tok = tokenReader();
  try {
    const out = mod.default(tok.read, svgUrl);
    for (const [k, v] of Object.entries(out ?? {})) {
      if (!/^--[a-z0-9-]+$/.test(k) || typeof v !== 'string') continue;
      root.style.setProperty(k, v);
      frameVarsSet.add(k);
    }
    const frame = out?.[t.nineSlice.var];
    if (frame) {
      root.style.setProperty('--kit-frame', frame);
      frameVarsSet.add('--kit-frame');
    }
  } finally {
    tok.done();
  }
};

let iconsFor: KitId | null = null;
const loadIcons = async (t: KitTheme) => {
  if (iconsFor === t.key && document.getElementById(ICONS_ID)) return;
  const text = await fetch(kitUrl(`${t.key}/icons.svg`)).then((r) => (r.ok ? r.text() : ''));
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const svg = doc.documentElement;
  if (!svg || svg.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) throw new Error('kit icons did not parse');
  svg.querySelectorAll('script, foreignObject').forEach((n) => n.remove());
  // Hidden by size, not display:none: a hidden sprite's gradients and patterns stop drawing.
  const host = document.createElement('div');
  host.id = ICONS_ID;
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
  host.appendChild(document.importNode(svg, true));
  document.getElementById(ICONS_ID)?.remove();
  document.body.appendChild(host);
  iconsFor = t.key;
};

/** The extras a kit may bring: its own backdrop pictures and title font, and which roles it draws itself. */
const EXTRA_VARS = ['--kit-backdrop-img', '--kit-backdrop-lite', '--kit-font-display', ...HUB_DEVICES.map((d) => `--kit-device-${d}`)] as const;
const loadedFonts = new Map<string, FontFace>();
const applyExtras = async (t: KitTheme, root: HTMLElement) => {
  for (const k of EXTRA_VARS) root.style.removeProperty(k);
  if (t.roles.length) root.setAttribute('data-kit-roles', t.roles.join(' '));
  else root.removeAttribute('data-kit-roles');
  // The Hub device frames it draws (data-kit-devices) and its pictures of them (--kit-device-<name>).
  const devices = kitDeviceNames(t);
  if (devices.length) root.setAttribute('data-kit-devices', devices.join(' '));
  else root.removeAttribute('data-kit-devices');
  for (const [name, file] of Object.entries(t.devices)) root.style.setProperty(`--kit-device-${name}`, `url("${kitUrl(`${t.key}/${file}`)}")`);
  if (t.backdrop) root.style.setProperty('--kit-backdrop-img', `url("${kitUrl(`${t.key}/${t.backdrop}`)}")`);
  if (t.backdropLite) root.style.setProperty('--kit-backdrop-lite', `url("${kitUrl(`${t.key}/${t.backdropLite}`)}")`);
  setKitSounds(Object.entries(t.sounds).map(([kind, file]) => ({ kind, url: kitUrl(`${t.key}/${file}`) })));
  if (t.font && typeof FontFace !== 'undefined' && document.fonts) {
    const family = `pz-kit-display-${t.key}`;
    let face = loadedFonts.get(family);
    if (!face) {
      face = new FontFace(family, `url("${kitUrl(`${t.key}/${t.font}`)}")`, { display: 'swap' });
      await face.load();
      document.fonts.add(face);
      loadedFonts.set(family, face);
    }
    root.style.setProperty('--kit-font-display', `"${family}"`);
  }
};

const clearRoot = (root: HTMLElement) => {
  root.removeAttribute('data-kit-ready');
  unwatchKitFrames(root);
  root.removeAttribute('data-kit');
  root.removeAttribute('data-kit-roles');
  root.removeAttribute('data-kit-devices');
  for (const k of EXTRA_VARS) root.style.removeProperty(k);
  setKitSounds([]);
  for (const a of recolourAttrs) root.removeAttribute(a);
  recolourAttrs = [];
  for (const k of [...KIT_VAR_KEYS, ...frameVarsSet]) root.style.removeProperty(k);
  frameVarsSet.clear();
};

/** Takes any kit off: the look underneath (Survival glass or Classic) shows as it was. */
export const removeKit = () => {
  if (typeof document === 'undefined') return;
  seq++;
  clearRoot(document.documentElement);
  removeLinks();
  document.getElementById(ICONS_ID)?.remove();
  iconsFor = null;
  if (state.theme) {
    state = { theme: null, option: null, icons: false };
    announce();
  }
};

/**
 * Puts a kit on (or changes its recolour option); '' takes it off. Safe to call again and again:
 * the newest call wins, files already loaded are not fetched again.
 */
export const applyKit = async (key: KitId | '', option?: string): Promise<void> => {
  if (typeof document === 'undefined') return;
  if (!key || !kitsSupported()) return removeKit();
  const mine = ++seq;
  const root = document.documentElement;
  try {
    const manifest = await loadKitManifest();
    const t = manifest.themes.find((x) => x.key === key);
    if (!t) {
      if (mine === seq) removeKit();
      return;
    }
    const opt = kitOption(t, option);
    const sameKit = state.theme?.key === key && root.getAttribute('data-kit-ready') === key;
    if (!sameKit) {
      const links = await Promise.all([loadLink(`${LINK_IDS.tokens}-next`, kitUrl(`${key}/tokens.css`)), loadLink(`${LINK_IDS.kit}-next`, kitUrl(`${key}/kit.css`))]);
      if (mine !== seq) {
        links.forEach((l) => l.id.endsWith('-next') && l.remove());
        return;
      }
      root.removeAttribute('data-kit-ready');
      commitLinks(links);
    }
    root.setAttribute('data-kit', key);
    for (const a of recolourAttrs) root.removeAttribute(a);
    recolourAttrs = [];
    if (t.recolour && opt) {
      const attr = `data-${t.recolour.attr}`;
      root.setAttribute(attr, opt);
      recolourAttrs.push(attr);
    }
    for (const [k, v] of Object.entries(kitVars(t, opt))) root.style.setProperty(k, v);
    await drawFrame(t, root).catch(() => undefined);
    // A picture or font that does not load leaves the app's own in place.
    await applyExtras(t, root).catch(() => root.style.removeProperty('--kit-font-display'));
    const icons = await loadIcons(t)
      .then(() => true)
      .catch(() => {
        document.getElementById(ICONS_ID)?.remove();
        iconsFor = null;
        return false;
      });
    if (mine !== seq) return;
    root.setAttribute('data-kit-ready', key);
    // Its frames measured now that they draw: kits.css grows the sized roles by them (kitFrames.ts).
    watchKitFrames(root);
    state = { theme: t, option: opt, icons };
    announce();
  } catch {
    if (mine === seq) removeKit();
  }
};
