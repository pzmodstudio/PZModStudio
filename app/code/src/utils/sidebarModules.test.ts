import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SIDEBAR_MODULES,
  defaultModules,
  isDefaultModules,
  mergeOrder,
  modeOrder,
  moveModule,
  parseSidebarModules,
  setHidden,
  setLook,
  stepModule,
  isTileImage,
  lookImages,
  setView,
  tileImagePath,
  tileSize,
  tileSizeShows,
} from './sidebarModules';

describe('mergeOrder', () => {
  it('keeps the kept order', () => {
    expect(mergeOrder(['C', 'A', 'B'], ['A', 'B', 'C'])).toEqual(['C', 'A', 'B']);
  });
  it('drops screens the app no longer has', () => {
    expect(mergeOrder(['C', 'X', 'A', 'B'], ['A', 'B', 'C'])).toEqual(['C', 'A', 'B']);
  });
  it('puts a new screen after the one the default puts before it', () => {
    expect(mergeOrder(['C', 'A'], ['A', 'N', 'C'])).toEqual(['C', 'A', 'N']);
    expect(mergeOrder(['C', 'A'], ['N', 'A', 'C'])).toEqual(['N', 'C', 'A']);
  });
  it('is the default with nothing kept', () => {
    expect(mergeOrder([], ['A', 'B'])).toEqual(['A', 'B']);
  });
});

describe('parseSidebarModules', () => {
  it('falls back to the default for nothing or junk', () => {
    expect(parseSidebarModules(null)).toEqual(DEFAULT_SIDEBAR_MODULES);
    expect(parseSidebarModules('{oops')).toEqual(DEFAULT_SIDEBAR_MODULES);
    expect(parseSidebarModules('[1,2]')).toEqual(DEFAULT_SIDEBAR_MODULES);
  });
  it('keeps what is valid and leaves the rest', () => {
    const s = parseSidebarModules(
      JSON.stringify({
        order: { advanced: ['SAVES', 'SAVES', 3, 'MONITOR'], simple: 'x' },
        hidden: { simple: ['BROWSE'] },
        looks: { SAVES: { icon: 'Flame', color: 'sky' }, MAPS: { icon: 'NotAnIcon', color: 'black' }, HEALTH: { color: 'red' } },
      }),
    );
    expect(s.order).toEqual({ advanced: ['SAVES', 'MONITOR'], simple: [] });
    expect(s.hidden).toEqual({ advanced: [], simple: ['BROWSE'] });
    expect(s.looks).toEqual({ SAVES: { icon: 'Flame', color: 'sky' }, HEALTH: { color: 'red' } });
  });
});

describe('moving and hiding', () => {
  const base = DEFAULT_SIDEBAR_MODULES;
  it('moves a module before or after another, per mode', () => {
    const s = moveModule(base, 'advanced', 'SERVERS', 'PROFILES', false);
    expect(modeOrder(s, 'advanced')[1]).toBe('SERVERS');
    expect(modeOrder(s, 'simple')).toEqual(defaultModules('simple'));
    const t = moveModule(base, 'advanced', 'PROFILES', 'SAVES', true);
    expect(modeOrder(t, 'advanced').slice(1, 3)).toEqual(['SAVES', 'PROFILES']);
  });
  it('steps among the shown modules only', () => {
    const s = stepModule(base, 'simple', 'BROWSE', -1, ['HOME', 'BROWSE', 'SAVES']);
    expect(modeOrder(s, 'simple').indexOf('BROWSE')).toBeLessThan(modeOrder(s, 'simple').indexOf('HOME'));
    expect(stepModule(base, 'simple', 'HOME', -1, ['HOME', 'BROWSE'])).toBe(base);
  });
  it('hides into More and shows again, never losing the module', () => {
    const s = setHidden(base, 'advanced', 'MAPS', true);
    expect(s.hidden.advanced).toEqual(['MAPS']);
    expect(modeOrder(s, 'advanced')).toContain('MAPS');
    expect(setHidden(s, 'advanced', 'MAPS', false).hidden.advanced).toEqual([]);
  });
  it('takes the part of the module it is dropped on', () => {
    const s = setHidden(base, 'advanced', 'MAPS', true);
    expect(moveModule(s, 'advanced', 'SAVES', 'MAPS', true).hidden.advanced).toEqual(['MAPS', 'SAVES']);
    expect(moveModule(s, 'advanced', 'MAPS', 'SAVES', false).hidden.advanced).toEqual([]);
  });
  it('knows the default and a look removed', () => {
    expect(isDefaultModules(base)).toBe(true);
    const s = setLook(base, 'SAVES', { color: 'teal' });
    expect(isDefaultModules(s)).toBe(false);
    expect(isDefaultModules(setLook(s, 'SAVES', {}))).toBe(true);
    expect(isDefaultModules(setHidden(base, 'simple', 'HOME', true))).toBe(false);
  });
});

describe('column views and module looks', () => {
  it('reads the view, the squares per row and every part of a look', () => {
    const s = parseSidebarModules(
      JSON.stringify({ view: 'grid', cols: 3, looks: { MOD_LIST: { color: 'red', image: 'MOD_LIST.png', imageAt: 5, size: 'l', badge: false }, MAPS: { size: 'xl', image: '../x.png' } } }),
    );
    expect(s.view).toBe('grid');
    expect(s.cols).toBe(3);
    expect(s.looks).toEqual({ MOD_LIST: { color: 'red', image: 'MOD_LIST.png', imageAt: 5, size: 'l', badge: false } });
  });
  it('falls back to the list with 2 per row', () => {
    const s = parseSidebarModules(JSON.stringify({ view: 'tiles', cols: 7 }));
    expect([s.view, s.cols]).toEqual(['list', 2]);
    expect(isDefaultModules(s)).toBe(true);
    expect(isDefaultModules(setView(s, 'banner'))).toBe(false);
  });
  it('takes only a picture named after its module', () => {
    expect(isTileImage('MOD_LIST', 'MOD_LIST.jpeg')).toBe(true);
    expect(isTileImage('MOD_LIST', 'MAPS.png')).toBe(false);
    expect(isTileImage('MOD_LIST', 'MOD_LIST.exe')).toBe(false);
    expect(isTileImage('../X', '../X.png')).toBe(false);
  });
  it('says where the picture is kept', () => {
    expect(tileImagePath('C:\\Users\\me\\AppData\\Roaming\\PZModStudio\\appearance\\modules\\', 'MAPS.png')).toBe('C:\\Users\\me\\AppData\\Roaming\\PZModStudio\\appearance\\modules\\MAPS.png');
    expect(tileImagePath('/home/me/.config/PZModStudio/appearance/modules', 'MAPS.png')).toBe('/home/me/.config/PZModStudio/appearance/modules/MAPS.png');
  });
  it('a look back to nothing is dropped, and pictures are listed for the reset', () => {
    let s = setLook(DEFAULT_SIDEBAR_MODULES, 'SAVES', { image: 'SAVES.png', size: 'm' });
    expect(lookImages(s)).toEqual(['SAVES']);
    s = setLook(s, 'SAVES', { image: undefined, size: undefined });
    expect(s.looks).toEqual({});
  });
  it('the grid starts small, the banner normal', () => {
    expect(tileSize({}, 'grid')).toBe('s');
    expect(tileSize({}, 'banner')).toBe('m');
    expect(tileSize({ size: 'l' }, 'grid')).toBe('l');
  });
  it('offers the size only where tiles are drawn: the column in Grid or Banner', () => {
    expect(tileSizeShows('grid')).toBe(true);
    expect(tileSizeShows('banner')).toBe(true);
    expect(tileSizeShows('list')).toBe(false);
    expect(tileSizeShows('icons')).toBe(false);
    expect(tileSizeShows('grid', true)).toBe(false);
  });
});
