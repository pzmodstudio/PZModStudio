import { describe, expect, it } from 'vitest';
import { DEFAULT_SIDEBAR_MODULES, isDefaultModules, modeOrder, parseSidebarModules, setHidden, setLook } from './sidebarModules';
import { barList, copySplit, dropModule, forgetLayout, migrateModulePins, moveToBar, moveToColumn, numbered, splitModules, stepBar } from './moduleSplit';
import { DEFAULT_PINS, addPin } from './pins';

const both = { column: true, bar: true };
const base = moveToBar(moveToBar(DEFAULT_SIDEBAR_MODULES, 'column', 'MAPS'), 'column', 'SAVES');

describe('a module lives in one place', () => {
  it('moved to the bar it leaves the column, in the bar order it was moved', () => {
    const p = splitModules(base, 'advanced', 'column', both);
    expect(p.bar).toEqual(['MAPS', 'SAVES']);
    expect(p.column).not.toContain('MAPS');
    expect(p.column).not.toContain('SAVES');
    expect([...p.column, ...p.bar].sort()).toEqual([...modeOrder(base, 'advanced')].sort());
  });
  it('back in the column it takes its old place and keeps its look', () => {
    const looked = setLook(base, 'SAVES', { icon: 'Zap', color: 'red' });
    const back = moveToColumn(looked, 'column', 'SAVES');
    expect(splitModules(back, 'advanced', 'column', both).column).toEqual(modeOrder(DEFAULT_SIDEBAR_MODULES, 'advanced').filter((id) => id !== 'MAPS'));
    expect(back.looks.SAVES).toEqual({ icon: 'Zap', color: 'red' });
  });
  it('each layout keeps its own split', () => {
    const s = moveToBar(base, 'compact', 'HEALTH');
    expect(splitModules(s, 'advanced', 'compact', both).bar).toEqual(['HEALTH']);
    expect(splitModules(s, 'advanced', 'column', both).bar).toEqual(['MAPS', 'SAVES']);
    expect(splitModules(s, 'advanced', 'own:1', both).bar).toEqual([]);
  });
  it('with the bar off every module is in the column; the split comes back with the bar', () => {
    const off = splitModules(base, 'advanced', 'column', { column: true, bar: false });
    expect(off.bar).toEqual([]);
    expect(off.column).toEqual(modeOrder(base, 'advanced'));
    expect(barList(base, 'column')).toEqual(['MAPS', 'SAVES']);
  });
  it('without a column (Bar only) every module is in the bar', () => {
    expect(splitModules(base, 'advanced', 'bar', { column: false, bar: true }).bar).toEqual(modeOrder(base, 'advanced'));
  });
  it('Simple shows only its own modules of the split', () => {
    expect(splitModules(moveToBar(base, 'column', 'MERGER'), 'simple', 'column', both).bar).not.toContain('MERGER');
  });
  it('hidden stays hidden in the bar', () => {
    const s = setHidden(base, 'advanced', 'MAPS', true);
    expect(splitModules(s, 'advanced', 'column', both).bar).toContain('MAPS');
    expect(s.hidden.advanced).toContain('MAPS');
  });
  it('steps and drops move it between and within the places', () => {
    expect(barList(stepBar(base, 'column', 'SAVES', -1, ['MAPS', 'SAVES']), 'column')).toEqual(['SAVES', 'MAPS']);
    const toBar = dropModule(base, 'advanced', 'column', true, 'HEALTH', 'MAPS', true);
    expect(barList(toBar, 'column')).toEqual(['MAPS', 'HEALTH', 'SAVES']);
    const toCol = dropModule(base, 'advanced', 'column', true, 'MAPS', 'HOME', true);
    expect(barList(toCol, 'column')).toEqual(['SAVES']);
    expect(modeOrder(toCol, 'advanced').slice(0, 2)).toEqual(['HOME', 'MAPS']);
  });
  it('Ctrl+1…9 counts the column first, then the bar', () => {
    expect(numbered(['HOME', 'PROFILES'], ['MAPS'])).toEqual(['HOME', 'PROFILES', 'MAPS']);
    expect(numbered(Array.from({ length: 8 }, (_, n) => `C${n}`), ['A', 'B'])).toEqual([...Array.from({ length: 8 }, (_, n) => `C${n}`), 'A']);
  });
  it('is kept, read back, and reset puts everything in the column', () => {
    const read = parseSidebarModules(JSON.stringify({ ...base, bar: { ...base.bar, bogus: ['MAPS'], compact: ['NOPE', 'MAPS'] } }));
    expect(read.bar).toEqual({ column: ['MAPS', 'SAVES'], compact: ['MAPS'] });
    expect(isDefaultModules(base)).toBe(false);
    expect(isDefaultModules(moveToColumn(moveToColumn(base, 'column', 'MAPS'), 'column', 'SAVES'))).toBe(true);
  });
  it('a removed layout forgets its split; a saved one starts with it', () => {
    expect(barList(forgetLayout(base, 'column'), 'column')).toEqual([]);
    expect(barList(copySplit(base, 'column', 'own:2'), 'own:2')).toEqual(['MAPS', 'SAVES']);
  });
});

describe('screens pinned before', () => {
  const pins = addPin(addPin(addPin(DEFAULT_PINS, { kind: 'mod', id: 'A', name: 'A' }), { kind: 'module', id: 'MAPS', name: 'Maps' }), { kind: 'module', id: 'SETTINGS', name: 'Settings' });
  it('become modules moved to the bar in every layout with a column, and the pins go', () => {
    const out = migrateModulePins(pins, DEFAULT_SIDEBAR_MODULES, ['column', 'bar', 'compact', 'own:1'])!;
    expect(out.pins.pins.map((p) => p.kind)).toEqual(['mod']);
    expect(out.modules.bar).toEqual({ column: ['MAPS'], compact: ['MAPS'], 'own:1': ['MAPS'] });
  });
  it('nothing to do without module pins', () => {
    expect(migrateModulePins(DEFAULT_PINS, DEFAULT_SIDEBAR_MODULES, ['column'])).toBeNull();
  });
});
