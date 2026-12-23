import { describe, expect, it } from 'vitest';
// @ts-expect-error node's fs, in a test that runs on node (the app itself has no @types/node)
import { readFileSync } from 'node:fs';
import type { HealthIssue } from '../types';
import { FRAMES } from '../components/hub/hubWidgets';
import { HUB_DEVICES } from './deviceFrames';
import { BTN_TONES, btnTone } from './btnTone';
import { Palette, Star, Trash2, Check } from 'lucide-react';
import { KIT_DEVICE_MAX_BYTES, KIT_ROLES, kitDeviceNames, parseKitManifest } from './kits';
import {
  appBusyAttrs,
  busyAttr,
  findingAttrs,
  firstGroupColor,
  groupHeadAttrs,
  kitSourceOf,
  modRowAttrs,
  rowStateOf,
  setAttrs,
} from './stateAttrs';

/**
 * The state attributes promised to PZ Kit Forge (private/forge-brief/RESPUESTA-A-FORGE.md, section 3)
 * and the Hub's device frames a kit may replace. Names and values may grow, none may go.
 */

const src = (rel: string): string => (readFileSync as (p: URL, enc: 'utf8') => string)(new URL(`../${rel}`, import.meta.url), 'utf8');

const issue = (o: Partial<HealthIssue>): HealthIssue => ({ severity: 'warning', code: 'x', mod_id: 'm', message: '', fixes: [], related: [], ...o });

describe('a mod row says its state', () => {
  it('worst finding first: error > conflict > warn > ok; missing and loading apart', () => {
    expect(rowStateOf([], true)).toBe('ok');
    expect(rowStateOf(null, true)).toBe('loading');
    expect(rowStateOf([issue({ severity: 'error' })], false)).toBe('missing');
    expect(rowStateOf([issue({ code: 'dependency_after' })])).toBe('warn');
    expect(rowStateOf([issue({ code: 'incompatible' }), issue({ code: 'dependency_after' })])).toBe('conflict');
    expect(rowStateOf([issue({ code: 'script_conflict' })])).toBe('conflict');
    expect(rowStateOf([issue({ code: 'incompatible' }), issue({ severity: 'error', code: 'missing_dependency' })])).toBe('error');
    // Nothing to do, or already fixed: no light.
    expect(rowStateOf([issue({ severity: 'info', code: 'file_conflict_on_purpose' })])).toBe('ok');
    expect(rowStateOf([issue({ code: 'compatible_copy', state: 'handled' })])).toBe('ok');
  });

  it('a Workshop mod on, selected, starred, in a coloured group, with a load time and errors', () => {
    expect(
      modRowAttrs({ id: 'BetterSorting', on: true, state: 'error', selected: true, source: 'steam', favorite: true, groupColor: 'sky', loadMs: 1234.4, errors: 3 }),
    ).toEqual({
      'data-on': 'true',
      'data-state': 'error',
      'data-selected': 'true',
      'data-hidden': undefined,
      'data-studio': undefined,
      'data-package': undefined,
      'data-source': 'steam',
      'data-favorite': 'true',
      'data-group-color': 'sky',
      'data-load-ms': '1234',
      'data-errors': '3',
    });
  });

  it('an off, hidden local mod: only what is true is there (data-on always)', () => {
    const a = modRowAttrs({ id: 'MyLocal', on: false, state: 'ok', hidden: true, source: 'local', groupColor: 'not-a-colour', loadMs: null, errors: 0 });
    expect(a['data-on']).toBe('false');
    expect(a['data-hidden']).toBe('true');
    expect(a['data-selected']).toBeUndefined();
    expect(a['data-group-color']).toBeUndefined();
    expect(a['data-load-ms']).toBeUndefined();
    expect(a['data-errors']).toBeUndefined();
  });

  it("the Studio's tools are studio, its Merger packages are packages", () => {
    for (const id of ['Z_StudioLink', 'Z_ClaudeAgent', 'PZModStudio_Profiler', 'Z_PZModStudio_Bridge']) {
      const a = modRowAttrs({ id, on: true, state: 'ok', source: 'studio' });
      expect(a['data-studio'], id).toBe('true');
      expect(a['data-package'], id).toBeUndefined();
    }
    const p = modRowAttrs({ id: 'Z_PZModStudio_Main_MergePatch', on: true, state: 'ok' });
    expect(p['data-package']).toBe('true');
    expect(p['data-studio']).toBeUndefined();
  });

  it('sources in four words, the first coloured group', () => {
    expect(kitSourceOf('steam')).toBe('steam');
    expect(kitSourceOf('nexus')).toBe('nexus');
    expect(kitSourceOf('studio')).toBe('studio');
    for (const k of ['local', 'manual', 'upload', 'compat'] as const) expect(kitSourceOf(k)).toBe('local');
    expect(firstGroupColor(['Plain', 'Maps', 'Guns'], { Maps: 'amber', Guns: 'rose' })).toBe('amber');
    expect(firstGroupColor(['Plain'], { Plain: 'purple' })).toBeNull();
    expect(firstGroupColor(undefined, undefined)).toBeNull();
  });

  it('the Mod List row and the other lists carry them', () => {
    const list = src('components/load_order/ModListRow.tsx');
    expect(list).toContain('{...kitAttrs}');
    expect(list).toMatch(/modRowAttrs\(\{\s*id,\s*on: mod\.enabled,/);
    const item = src('components/mods/ModItem.tsx');
    expect(item).toContain('{...modRowAttrs({');
    // The list's own look moved to data-item-state; data-state is the kit's word now.
    expect(item).toContain('data-item-state={item.state}');
    expect(src('components/mods/modItem.css')).not.toMatch(/\.pz-mi\[data-state=/);
  });
});

describe('a group heading says its state', () => {
  it('open, selected, locked, hidden, counts and colour', () => {
    expect(groupHeadAttrs({ open: true, selected: true, locked: true, hidden: false, onCount: 3, total: 5, color: 'violet' })).toEqual({
      'data-open': 'true',
      'data-selected': 'true',
      'data-locked': 'true',
      'data-hidden': undefined,
      'data-on-count': '3',
      'data-total': '5',
      'data-color': 'violet',
    });
    expect(groupHeadAttrs({ open: false, onCount: 0, total: 2, hidden: true })).toMatchObject({ 'data-open': 'false', 'data-hidden': 'true', 'data-color': undefined });
    expect(src('components/load_order/LoadOrderModule.tsx')).toContain('{...groupHeadAttrs({ open,');
  });
});

describe('findings, buttons and the window', () => {
  it('a finding card: worst severity and whose move', () => {
    expect(findingAttrs([issue({ severity: 'info' }), issue({ severity: 'error' })], 'act')).toEqual({ 'data-severity': 'error', 'data-state': 'act' });
    expect(findingAttrs([issue({})], 'recommended')).toEqual({ 'data-severity': 'warn', 'data-state': 'optional' });
    expect(findingAttrs([issue({ severity: 'info' })], 'info')).toEqual({ 'data-severity': 'info', 'data-state': 'nothing' });
    expect(findingAttrs([issue({ severity: 'info' })], 'handled')['data-state']).toBe('fixed');
    expect(src('components/health/HealthModule.tsx').match(/\{\.\.\.findingAttrs\(/g)?.length).toBeGreaterThanOrEqual(4);
  });

  it('data-busy on Auto-sort, Refresh, Play and Check again', () => {
    expect(busyAttr(true)).toEqual({ 'data-busy': 'true' });
    expect(busyAttr(false)).toEqual({ 'data-busy': undefined });
    expect(src('components/load_order/LoadOrderModule.tsx')).toContain('{...busyAttr(sorting)}');
    expect(src('components/load_order/LoadOrderModule.tsx')).toContain('{...busyAttr(isRefreshing)}');
    expect(src('components/layout/StudioHeader.tsx')).toContain('{...busyAttr(launching)}');
    expect(src('components/health/HealthModule.tsx')).toContain('{...busyAttr(checking)}');
  });

  it('<html> says when Steam downloads and when a long task runs', () => {
    expect(appBusyAttrs({ downloading: true, task: 'compat_copy' })).toEqual({ 'data-downloading': 'true', 'data-busy-task': 'compat_copy' });
    expect(appBusyAttrs({ downloading: false, task: null })).toEqual({ 'data-downloading': undefined, 'data-busy-task': undefined });
    expect(appBusyAttrs({ downloading: false, task: 'bad value"' })['data-busy-task']).toBeUndefined();
    expect(src('App.tsx')).toContain('<BusyAttrs checking={health.checking} />');
    const set: Record<string, string> = { 'data-downloading': 'true' };
    const el = {
      hasAttribute: (k: string) => k in set,
      getAttribute: (k: string) => set[k] ?? null,
      setAttribute: (k: string, v: string) => (set[k] = v),
      removeAttribute: (k: string) => delete set[k],
    } as unknown as HTMLElement;
    setAttrs(el, { 'data-downloading': undefined, 'data-busy-task': 'check' });
    expect(set).toEqual({ 'data-busy-task': 'check' });
  });
});

describe('the Hub device frames a kit may replace', () => {
  it('has stable names: every Hub frame but the plain panel', () => {
    expect([...HUB_DEVICES]).toEqual(['paper', 'folder', 'clip', 'tv', 'crate', 'metal', 'tableradio', 'terminal', 'mirror', 'parchment', 'crt', 'radio']);
    expect(FRAMES.filter((f) => f !== '').sort()).toEqual([...HUB_DEVICES].sort());
    const card = src('components/hub/HubCard.tsx');
    expect(card).toContain('data-device={kitDevice}');
    expect(card).toContain("' pz-device-frame'");
  });

  it("gates the Studio's drawing of each device behind the kit's", () => {
    const css = src('components/hub/hub.css') + src('theme/devices.css');
    for (const d of HUB_DEVICES) {
      const gate = `.hub-frame-${d}:where(:not(html[data-kit-roles~="devices"] *, html[data-kit-devices~="${d}"] *))`;
      expect(css, d).toContain(gate);
      // No ungated rule of that frame is left.
      expect(css.match(new RegExp(`\\.hub-frame-${d}(?![\\w-]|:where)`, 'g')), d).toBeNull();
      expect(css, d).toContain(`html[data-kit-devices~="${d}"] .pz-device-frame[data-device="${d}"] > .pz-dv`);
    }
    expect(css).toContain('html[data-kit-roles~="devices"] .pz-device-frame > .pz-dv');
    expect(KIT_ROLES).toContain('devices');
  });

  it('reads devices/<name>.svg|png from the manifest, known names and within 300 KB', () => {
    expect(KIT_DEVICE_MAX_BYTES).toBe(300 * 1024);
    const m = parseKitManifest({
      themes: [
        {
          key: 'survival',
          accent: '--a',
          devices: { tv: 'devices/tv.svg', crate: 'devices/crate.png', toaster: 'devices/toaster.svg', radio: '../x.svg', paper: 'devices/paper.gif', clip: 'devices/clip.svg' },
          files: { 'devices/tv.svg': 40_000, 'devices/crate.png': 200_000, 'devices/clip.svg': 400_000 },
        },
        { key: 'lab', accent: '--a', roles: ['devices'] },
      ],
    });
    expect(m.themes[0].devices).toEqual({ tv: 'devices/tv.svg', crate: 'devices/crate.png' });
    expect(kitDeviceNames(m.themes[0])).toEqual(['tv', 'crate']);
    expect(m.themes[1].devices).toEqual({});
    expect(kitDeviceNames(m.themes[1])).toEqual([...HUB_DEVICES]);
    const loader = src('theme/kitLoader.ts');
    expect(loader).toContain("root.setAttribute('data-kit-devices'");
    expect(loader).toContain("root.removeAttribute('data-kit-devices')");
    const sync = src('../scripts/kits-sync.cjs');
    expect(sync).toContain('const DEVICE_MAX_BYTES = 300 * 1024;');
    expect(sync).toContain(`const DEVICE_NAMES = [${HUB_DEVICES.map((d) => `'${d}'`).join(', ')}];`);
    expect(sync).toMatch(/'font-display', 'devices'\]/);
  });
});

describe('a button says its tone (data-tone on .pz-btn)', () => {
  it('the six words of the menus', () => {
    expect([...BTN_TONES]).toEqual(['danger', 'good', 'go', 'look', 'fav', 'neutral']);
  });

  it('given first, then danger, then its icon, then the primary variant; neutral otherwise', () => {
    expect(btnTone({ tone: 'look', className: 'pz-btn pz-btn-danger' })).toBe('look');
    expect(btnTone({ danger: true })).toBe('danger');
    expect(btnTone({ className: 'pz-btn pz-btn-danger px-3' })).toBe('danger');
    expect(btnTone({ className: 'pz-btn px-3 bg-red-700 hover:bg-red-600' })).toBe('danger');
    expect(btnTone({ className: 'pz-btn px-3 bg-bad-700 hover:bg-bad-600' })).toBe('danger');
    expect(btnTone({ className: 'pz-btn hover:bg-red-600 text-red-300' })).toBe('neutral');
    expect(btnTone({ className: 'pz-btn hover:bg-bad-600 text-bad-300' })).toBe('neutral');
    expect(btnTone({ className: 'pz-btn', icon: Trash2 })).toBe('danger');
    expect(btnTone({ kind: 'primary', icon: Check })).toBe('good');
    expect(btnTone({ className: 'pz-btn', icon: Palette })).toBe('look');
    expect(btnTone({ className: 'pz-btn', icon: Star })).toBe('fav');
    expect(btnTone({ kind: 'primary' })).toBe('go');
    expect(btnTone({ className: 'pz-btn pz-btn-primary pz-go-s' })).toBe('go');
    expect(btnTone({ className: 'pz-btn pz-btn-primaryish' })).toBe('neutral');
    expect(btnTone({})).toBe('neutral');
  });
});
