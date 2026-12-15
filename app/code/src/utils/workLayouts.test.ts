import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WORK_LAYOUTS,
  captureSpec,
  chooseLayout,
  effectiveLayout,
  layoutIds,
  nextLayout,
  parseSpec,
  parseWorkLayouts,
  removeOwnLayout,
  renameOwnLayout,
  resolveLayout,
  saveOwnLayout,
  setPerProfile,
  updateOwnLayout,
} from './workLayouts';

const bar = { on: true, position: 'bottom' as const, autoHide: false };
const base = { collapsed: false, taskbar: bar };
const spec = parseSpec({ column: 'icons', bar: 'auto', position: 'top', view: 'grid', cols: 3 });

describe('work layout presets', () => {
  it('Column is today: the folded state and the bar as kept', () => {
    expect(effectiveLayout(DEFAULT_WORK_LAYOUTS, 'column', { collapsed: true, taskbar: { ...bar, on: false } })).toEqual({ column: 'icons', bar: { ...bar, on: false } });
  });
  it('Bar only has no column and always shows the bar where it is kept', () => {
    expect(effectiveLayout(DEFAULT_WORK_LAYOUTS, 'bar', { collapsed: true, taskbar: { on: false, position: 'top', autoHide: true } })).toEqual({ column: 'none', bar: { on: true, position: 'top', autoHide: false } });
  });
  it('Compact is a rail of icons and a bar that hides', () => {
    expect(effectiveLayout(DEFAULT_WORK_LAYOUTS, 'compact', base)).toEqual({ column: 'icons', bar: { on: true, position: 'bottom', autoHide: true } });
  });
  it('an own layout brings its column, bar and view', () => {
    const { state, id } = saveOwnLayout(DEFAULT_WORK_LAYOUTS, 'Modding', spec, null);
    expect(effectiveLayout(state, id, base)).toEqual({ column: 'icons', bar: { on: true, position: 'top', autoHide: true }, view: 'grid', cols: 3 });
  });
  it('an unknown id falls back to Column', () => {
    expect(effectiveLayout(DEFAULT_WORK_LAYOUTS, 'own:9', base).column).toBe('full');
  });
});

describe('own layouts', () => {
  it('saves under a name, makes it the one in use, and replaces by the same name', () => {
    const a = saveOwnLayout(DEFAULT_WORK_LAYOUTS, '  Modding ', spec, null);
    expect(a.state.active).toBe(a.id);
    expect(a.state.own).toEqual([{ id: 'own:1', name: 'Modding', spec }]);
    const b = saveOwnLayout(a.state, 'modding', parseSpec({ column: 'none' }), null);
    expect(b.id).toBe('own:1');
    expect(b.state.own[0].spec.column).toBe('none');
    expect(layoutIds(b.state)).toEqual(['column', 'bar', 'compact', 'own:1']);
  });
  it('ignores an empty name', () => {
    expect(saveOwnLayout(DEFAULT_WORK_LAYOUTS, '   ', spec, null).state).toBe(DEFAULT_WORK_LAYOUTS);
  });
  it('renames, updates and removes; what used it goes back to Column', () => {
    let s = saveOwnLayout(setPerProfile(DEFAULT_WORK_LAYOUTS, true, 'p1'), 'Mine', spec, 'p1').state;
    s = chooseLayout(s, 'own:1', null);
    s = renameOwnLayout(s, 'own:1', 'Streaming');
    expect(s.own[0].name).toBe('Streaming');
    s = updateOwnLayout(s, 'own:1', { view: 'banner' });
    expect(s.own[0].spec.view).toBe('banner');
    s = removeOwnLayout(s, 'own:1');
    expect(s.own).toEqual([]);
    expect(s.active).toBe('column');
    expect(s.byProfile).toEqual({});
  });
  it('a layout without a column keeps its bar', () => {
    expect(parseSpec({ column: 'none', bar: 'off' }).bar).toBe('shown');
  });
  it('captures the screen as it is', () => {
    expect(captureSpec({ column: 'full', bar: { on: false, position: 'top', autoHide: false } }, 'banner', 2)).toEqual({ column: 'full', bar: 'off', position: 'top', view: 'banner', cols: 2 });
  });
  it('cycles through every layout', () => {
    const s = saveOwnLayout(DEFAULT_WORK_LAYOUTS, 'X', spec, null).state;
    expect(nextLayout(s, 'column')).toBe('bar');
    expect(nextLayout(s, 'own:1')).toBe('column');
  });
});

describe('per profile', () => {
  it('the same layout everywhere when off', () => {
    const s = chooseLayout(DEFAULT_WORK_LAYOUTS, 'bar', 'p1');
    expect(resolveLayout(s, 'p2')).toBe('bar');
  });
  it('each profile its own when on; others take the last chosen', () => {
    let s = setPerProfile(DEFAULT_WORK_LAYOUTS, true, 'p1');
    expect(s.byProfile).toEqual({ p1: 'column' });
    s = chooseLayout(s, 'compact', 'p1');
    expect(resolveLayout(s, 'p1')).toBe('compact');
    expect(resolveLayout(s, 'p2')).toBe('column');
    s = chooseLayout(s, 'bar', null);
    expect(resolveLayout(s, 'p2')).toBe('bar');
    expect(resolveLayout(s, 'p1')).toBe('compact');
  });
  it('turning it off keeps the layout in use now', () => {
    let s = chooseLayout(setPerProfile(DEFAULT_WORK_LAYOUTS, true, 'p1'), 'compact', 'p1');
    s = setPerProfile(s, false, 'p1');
    expect(s.perProfile).toBe(false);
    expect(resolveLayout(s, 'p9')).toBe('compact');
  });
});

describe('parseWorkLayouts', () => {
  it('reads what it wrote', () => {
    const s = saveOwnLayout(setPerProfile(DEFAULT_WORK_LAYOUTS, true, 'p1'), 'A', spec, 'p1').state;
    expect(parseWorkLayouts(JSON.stringify(s))).toEqual(s);
  });
  it('drops what it does not know', () => {
    const s = parseWorkLayouts(JSON.stringify({ active: 'own:7', own: [{ id: 'x', name: 'n' }, { id: 'own:2', name: '' }, { id: 'own:3', name: 'ok', spec: { view: 'wat' } }], byProfile: { p: 'nope', q: 'own:3' } }));
    expect(s.active).toBe('column');
    expect(s.own).toEqual([{ id: 'own:3', name: 'ok', spec: parseSpec({}) }]);
    expect(s.byProfile).toEqual({ q: 'own:3' });
  });
  it('is the default for junk', () => {
    expect(parseWorkLayouts('{')).toBe(DEFAULT_WORK_LAYOUTS);
    expect(parseWorkLayouts(null)).toBe(DEFAULT_WORK_LAYOUTS);
  });
});
