import { describe, expect, it, vi } from 'vitest';
import { HELP_SLOT, withHelp } from '../components/common/menuHelp';
import type { HealthIssue, ModInfo } from '../types';
import { DENSITY_KEY, ROW_HEIGHT, VIRTUAL_FROM, densityOf, parseDensities, repeatedKeys, rowWindow, setDensity, shapeModItem } from './modItem';
import { buildModItemMenu } from './modItemMenu';
import { layoutRadial } from '../components/common/radialRules';
import { DEVICE_DEFAULTS, DEVICE_FRAMES, DEVICE_SCREEN, LIGHT_FACE_MIN_ALPHA, deviceVars, deviceFrameFor, familyOf, isLightDevice } from '../theme/deviceFrames';
import { FRAMES, WIDGETS, themeFrame, widgetDef } from '../components/hub/hubWidgets';
import { MIN_CONTRAST, contrastRatio, mix } from '../theme/text';
import { WIN_SURFACES, resolveWinLook } from './winLook';

const mod = (over: Partial<ModInfo> = {}): ModInfo => ({ mod_id: 'Brita', name: 'Brita Weapons', dependencies: [], enabled: true, load_order_index: 0, workshop_id: '2200148440', poster_url: 'C:/mods/Brita/poster.png', ...over });
const issue = (code: string, state: HealthIssue['state'] = 'act'): HealthIssue => ({ severity: 'warning', state, code, mod_id: 'Brita', message: `${code} message`, fixes: [], related: [] });
const t = (k: string) => k;

describe('mod item shaping', () => {
  it('shows an installed mod on, with its kind badges and poster', () => {
    const s = shapeModItem({ id: 'Brita', mod: mod({ is_map_mod: true, is_library: true }) });
    expect(s).toMatchObject({ id: 'Brita', name: 'Brita Weapons', state: 'on', on: true, installed: true, workshopId: '2200148440', posterFile: 'C:/mods/Brita/poster.png' });
    expect(s.badges).toEqual(['map', 'library']);
  });

  it('drops the server backslash, takes the list state over the mod state', () => {
    const s = shapeModItem({ id: '\\Brita', mod: mod({ enabled: true }), on: false });
    expect(s.id).toBe('Brita');
    expect(s.state).toBe('off');
    expect(s.on).toBe(false);
  });

  it('a finding to act on makes it a warning; a handled one does not', () => {
    expect(shapeModItem({ id: 'Brita', mod: mod(), issues: [issue('missing_dependency')] }).state).toBe('warning');
    expect(shapeModItem({ id: 'Brita', mod: mod(), issues: [issue('x', 'handled'), issue('y', 'info')] }).state).toBe('on');
  });

  it('reads Java from Java-only findings, favorite from the caller, in a fixed order', () => {
    const s = shapeModItem({ id: 'Brita', mod: mod({ is_map_mod: true }), issues: [issue('java_link_broken', 'info')], favorite: true });
    expect(s.badges).toEqual(['favorite', 'java', 'map']);
  });

  it('a mod not on this PC is missing, keeps its Workshop id and given picture, no poster', () => {
    const s = shapeModItem({ id: '3000001', name: 'Neat Crafting', mod: null, workshopId: '3000001', preview: 'https://x/p.jpg' });
    expect(s).toMatchObject({ state: 'missing', on: false, installed: false, name: 'Neat Crafting', workshopId: '3000001', preview: 'https://x/p.jpg', posterFile: null });
    expect(shapeModItem({ id: 'Gone', mod: mod({ not_installed: true }) }).state).toBe('missing');
  });

  it('a local mod has no Workshop id (placeholder ids too)', () => {
    expect(shapeModItem({ id: 'Brita', mod: mod({ workshop_id: '9999999999' }) }).workshopId).toBeNull();
    expect(shapeModItem({ id: 'Brita', mod: mod({ workshop_id: undefined }) }).workshopId).toBeNull();
  });
});

describe('density, remembered per kind of list', () => {
  it('defaults: compact, a collection with the bigger picture', () => {
    expect(densityOf({}, 'profile')).toBe('compact');
    expect(densityOf({}, 'collection')).toBe('big');
  });

  it('keeps only what differs from the default, and reads it back', () => {
    let s = setDensity({}, 'profile', 'big');
    s = setDensity(s, 'collection', 'big');
    expect(s).toEqual({ profile: 'big' });
    const stored = JSON.stringify(s);
    expect(parseDensities(stored)).toEqual({ profile: 'big' });
    expect(densityOf(parseDensities(stored), 'profile')).toBe('big');
    expect(setDensity(s, 'profile', 'compact')).toEqual({});
  });

  it('ignores junk', () => {
    expect(parseDensities('not json')).toEqual({});
    expect(parseDensities(JSON.stringify({ profile: 'huge', nope: 'big', save: 'big' }))).toEqual({ save: 'big' });
    expect(DENSITY_KEY).toBe('pz_mod_item_density');
  });
});

describe('virtual rows', () => {
  it('draws only the rows in view plus a margin, with the rest as padding', () => {
    const h = ROW_HEIGHT.compact;
    const w = rowWindow(50 * h, 10 * h, h, 178, 4);
    expect(w.start).toBe(46);
    expect(w.end).toBe(64);
    expect(w.padTop).toBe(46 * h);
    expect(w.padBottom).toBe((178 - 64) * h);
    expect(w.end - w.start).toBeLessThan(VIRTUAL_FROM);
  });

  it('clamps at both ends', () => {
    expect(rowWindow(0, 300, 34, 178, 8)).toMatchObject({ start: 0, padTop: 0 });
    const end = rowWindow(999999, 300, 34, 178, 8);
    expect(end.end).toBe(178);
    expect(end.padBottom).toBe(0);
    expect(rowWindow(0, 300, 34, 0)).toEqual({ start: 0, end: 0, padTop: 0, padBottom: 0 });
  });
});

describe('the menu, from the shared builder', () => {
  const s = shapeModItem({ id: 'Brita', mod: mod() });
  const openWindow = vi.fn();
  const toggle = vi.fn();
  const pin = { label: 'pin', onSelect: () => undefined, slot: 'W' as const };

  it('has the Mod List row menu items and radial directions', () => {
    const items = buildModItemMenu(t, s, { openWindow, toggle, openWorkshop: () => undefined, openFolder: () => undefined, diagnosis: () => undefined, showInModList: () => undefined, favorite: { on: false, toggle: () => undefined }, pin, copyId: () => undefined });
    expect(items.map((i) => i.label)).toEqual([
      'windows.openInWindow',
      'modList.menu.switchOff',
      'modList.menu.openBrowser',
      'modDiagnosis.menu',
      'modList.menu.openFolder',
      'modItem.showInModList',
      'dialogs.keep.favorite',
      'pin',
      'modList.menu.copyId',
    ]);
    const slot = Object.fromEntries(items.filter((i) => i.slot).map((i) => [i.label, i.slot]));
    expect(slot).toEqual({ 'windows.openInWindow': 'NE', 'modList.menu.switchOff': 'S', 'modList.menu.openBrowser': 'N', 'modList.menu.openFolder': 'E', pin: 'W' });
    // On the ring, with every menu's Help at NW: nothing left empty, Open in a window and the
    // diagnosis at hand; More holds the last ones.
    const help = { label: 'help', onSelect: () => undefined, slot: HELP_SLOT, pinned: true };
    const ring = layoutRadial(withHelp(items, help, (c) => ({ label: 'other', children: c, onSelect: () => undefined })));
    expect(ring.slots.NW?.label).toBe('help');
    expect(ring.slots.NE?.label).toBe('windows.openInWindow');
    expect(Object.values(ring.slots).map((i) => i?.label)).toContain('modDiagnosis.menu');
    expect(ring.more.map((i) => i.label)).toEqual(['modItem.showInModList', 'dialogs.keep.favorite', 'modList.menu.copyId']);
    items[0].onSelect();
    expect(openWindow).toHaveBeenCalledWith(s);
    items[1].onSelect();
    expect(toggle).toHaveBeenCalledWith(s);
  });

  it('the Mod List detail: every action on one ring, the favourite star included', () => {
    const items = buildModItemMenu(t, s, { openWindow, toggle, openWorkshop: () => undefined, openFolder: () => undefined, diagnosis: () => undefined, favorite: { on: true, toggle: () => undefined }, pin, copyId: () => undefined });
    const ring = layoutRadial(items);
    expect(ring.more).toEqual([]);
    expect(Object.values(ring.slots).map((i) => i?.label)).toEqual(expect.arrayContaining(['windows.openInWindow', 'dialogs.keep.unfavorite']));
  });

  it('inside its own window: no Open in a window', () => {
    const items = buildModItemMenu(t, s, { toggle, favorite: { on: false, toggle: () => undefined } });
    expect(items.some((i) => i.label === 'windows.openInWindow')).toBe(false);
    expect(items.some((i) => i.label === 'dialogs.keep.favorite')).toBe(true);
  });

  it('greys what the list cannot do, with why', () => {
    const items = buildModItemMenu(t, s, { openWindow, toggle: null, toggleReason: 'only the active profile' });
    const sw = items.find((i) => i.slot === 'S')!;
    expect(sw).toMatchObject({ disabled: true, disabledReason: 'only the active profile' });
    expect(items.find((i) => i.label === 'modList.menu.openFolder')).toMatchObject({ disabled: true });
    // No toggle given at all: no on/off item.
    expect(buildModItemMenu(t, s, { openWindow }).some((i) => i.slot === 'S')).toBe(false);
  });

  it('a mod not installed: no switch or folder; search by name when it has no Workshop id', () => {
    const gone = shapeModItem({ id: 'Lost', name: 'Lost mod', mod: null });
    const items = buildModItemMenu(t, gone, { openWindow, toggle, searchWorkshop: () => undefined, pin });
    expect(items.map((i) => i.label)).toEqual(['windows.openInWindow', 'modList.menu.searchBrowser']);
  });
});

describe('device frames built from each theme', () => {
  it('maps each theme to its own devices; Classic is the Lab kit', () => {
    expect(familyOf('survival')).toBe('survival');
    expect(familyOf('classic')).toBe('lab');
    expect(deviceFrameFor('survival', 'doctor')).toBe('tv');
    expect(deviceFrameFor('survival', 'radio')).toBe('crate');
    expect(deviceFrameFor('classic', 'screen')).toBe('metal');
    expect(deviceFrameFor('country', 'screen')).toBe('tableradio');
    expect(deviceFrameFor('military', 'radio')).toBe('terminal');
    expect(deviceFrameFor('occult', 'doctor')).toBe('parchment');
    expect(deviceFrameFor('occult', 'screen')).toBe('mirror');
  });

  it('the Hub cards that show a screen default to the theme device, never the beige monitor', () => {
    for (const theme of ['survival', 'classic'] as const) {
      for (const id of ['doctor', 'live', 'mcp', 'console'] as const) {
        const f = themeFrame(widgetDef(id)!, theme);
        expect(f).not.toBe('crt');
        expect(f).toBe(deviceFrameFor(theme, widgetDef(id)!.device!));
      }
    }
    expect(themeFrame(widgetDef('servers')!, 'survival')).toBe('crate');
    expect(themeFrame(widgetDef('servers')!, 'classic')).toBe('');
    // The rest keep their frames: paper notes in Survival, plain panels in Classic.
    expect(themeFrame(widgetDef('notes')!, 'survival')).toBe('paper');
    expect(themeFrame(widgetDef('notes')!, 'classic')).toBe('');
    expect(WIDGETS.every((w) => w.survivalFrame !== 'crt')).toBe(true);
  });

  it('every device, and the beige monitor, can still be picked in the ⋯ menu', () => {
    for (const f of [...DEVICE_FRAMES, 'crt', 'radio']) expect(FRAMES).toContain(f);
    for (const family of Object.values(DEVICE_DEFAULTS)) for (const f of Object.values(family)) expect(f === '' || FRAMES.includes(f)).toBe(true);
  });

  it('every device text area reads at AA, body and quiet text', () => {
    for (const f of DEVICE_FRAMES) {
      const d = DEVICE_SCREEN[f];
      expect(contrastRatio(d.ink, d.bg), `${f} ink`).toBeGreaterThanOrEqual(MIN_CONTRAST);
      expect(contrastRatio(d.quiet, d.bg), `${f} quiet`).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
  });

  it('a light face kept at its least alpha still reads over a dark board', () => {
    for (const f of DEVICE_FRAMES.filter(isLightDevice)) {
      const d = DEVICE_SCREEN[f];
      for (const behind of ['#000000', '#1e293b']) expect(contrastRatio(d.quiet, mix(behind, d.bg, LIGHT_FACE_MIN_ALPHA)), `${f} over ${behind}`).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
  });

  it("windows: the theme's device is a surface, with the theme's own ink", () => {
    expect(WIN_SURFACES).toContain('device');
    expect(WIN_SURFACES).toContain('crt');
    const sv = resolveWinLook({ surface: 'device' }, 'survival', '#ffffff', false);
    expect(sv.ink).toBe(DEVICE_SCREEN.tv.ink);
    expect(sv.bg).toBe(DEVICE_SCREEN.tv.bg);
    const cl = resolveWinLook({ surface: 'device', alpha: 0.3 }, 'classic', '#ffffff', false);
    expect(cl.ink).toBe(DEVICE_SCREEN.metal.ink);
    expect(cl.ratio).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });
});

describe('the device colours come from the tested table', () => {
  it('deviceVars gives each card its DEVICE_SCREEN ink and quiet', () => {
    for (const f of DEVICE_FRAMES) expect(deviceVars(f)).toEqual({ '--dv-ink': DEVICE_SCREEN[f].ink, '--dv-quiet': DEVICE_SCREEN[f].quiet });
  });
});

describe('mod list row keys', () => {
  it('only a key seen twice needs its place in the list', () => {
    expect([...repeatedKeys([{ key: 'a' }, { key: 'b' }, { key: 'a' }, { key: 'c' }])]).toEqual(['a']);
    expect(repeatedKeys([{ key: 'a' }, { key: 'b' }]).size).toBe(0);
  });
});
