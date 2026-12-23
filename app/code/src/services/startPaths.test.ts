import { describe, expect, it } from 'vitest';
import type { StudioPathsUI, ZomboidFolderState } from '../types';
import { autoDetected, firstRunPaths, knownPaths, modListIn, noticeShown, openingPaths, withEarlierInstall, withPickedFolder } from './startPaths';

const paths = (over: Partial<StudioPathsUI>): StudioPathsUI => ({
  pz_install_dir: '',
  workshop_dir: '',
  user_zomboid_dir: '',
  mod_list_ini_path: '',
  is_valid: false,
  ...over,
});

describe('the folders the window opens with', () => {
  it('takes what the backend saved before what the window cached', () => {
    const saved = paths({ user_zomboid_dir: 'D:\\Gone\\Zomboid' });
    const cached = paths({ pz_install_dir: 'C:\\Game', user_zomboid_dir: 'C:\\Users\\x\\Zomboid' });
    expect(knownPaths(saved, cached)).toBe(saved);
  });

  it('uses the cached folders only when the backend saved none', () => {
    const cached = paths({ pz_install_dir: 'C:\\Game', user_zomboid_dir: 'C:\\Z' });
    expect(knownPaths(null, cached)).toBe(cached);
    expect(knownPaths(paths({}), cached)).toBe(cached);
    const cachedFolderOnly = paths({ user_zomboid_dir: 'C:\\Z' });
    expect(knownPaths(null, cachedFolderOnly)).toBe(cachedFolderOnly);
    expect(knownPaths(null, null)).toBeNull();
    expect(knownPaths(paths({ pz_install_dir: 'C:\\Game' }), null)).toBeNull();
    expect(knownPaths(null, paths({ pz_install_dir: 'C:\\Game' }))).toBeNull();
  });

  it('keeps a first-run detection only when one Zomboid folder was found', () => {
    const detected = paths({ pz_install_dir: 'C:\\Game', user_zomboid_dir: 'C:\\Users\\x\\Zomboid', mod_list_ini_path: 'C:\\Users\\x\\Zomboid\\mods\\default.txt', is_valid: true });
    expect(firstRunPaths(detected, ['C:\\Users\\x\\Zomboid'])).toEqual({ paths: detected, keep: true });
    expect(firstRunPaths({ ...detected, pz_install_dir: '', is_valid: false }, ['C:\\Users\\x\\Zomboid']).keep).toBe(true);
    expect(firstRunPaths(paths({}), []).keep).toBe(false);
  });

  it('a detection that found no game keeps the game folder saved earlier', () => {
    const detected = paths({ user_zomboid_dir: 'C:\\Z' });
    expect(withEarlierInstall(detected, paths({ pz_install_dir: 'D:\\Game', workshop_dir: 'D:\\W' }))).toEqual({ ...detected, pz_install_dir: 'D:\\Game', workshop_dir: 'D:\\W' });
    const found = paths({ pz_install_dir: 'C:\\Game' });
    expect(withEarlierInstall(found, paths({ pz_install_dir: 'D:\\Game' }))).toBe(found);
    expect(withEarlierInstall(detected, null)).toBe(detected);
  });

  it('with several Zomboid folders reads none until the player says which', () => {
    const detected = paths({ pz_install_dir: 'C:\\Game', user_zomboid_dir: 'C:\\Users\\x\\Zomboid', mod_list_ini_path: 'C:\\Users\\x\\Zomboid\\mods\\default.txt', is_valid: true });
    const first = firstRunPaths(detected, ['C:\\Users\\x\\Zomboid', 'C:\\Users\\x\\Documents\\Zomboid']);
    expect(first.keep).toBe(false);
    expect(first.paths).toEqual({ ...detected, user_zomboid_dir: '', mod_list_ini_path: '', is_valid: false });
  });

  it('the opening notice shows for a missing folder or several to pick from, never for a chosen one', () => {
    expect(noticeShown({ state: 'missing', path: 'D:\\Gone', candidates: [] })).toBe(true);
    expect(noticeShown({ state: 'not_chosen', path: '', candidates: ['A', 'B'] })).toBe(true);
    expect(noticeShown({ state: 'not_chosen', path: '', candidates: ['A'] })).toBe(false);
    expect(noticeShown({ state: 'not_chosen', path: '', candidates: [] })).toBe(false);
    expect(noticeShown({ state: 'chosen', path: 'D:\\Zomboid', candidates: [] })).toBe(false);
    expect(noticeShown(null)).toBe(false);
  });

  it('puts the mod list inside the chosen folder', () => {
    expect(modListIn('D:\\Zomboid')).toBe('D:\\Zomboid\\mods\\default.txt');
    expect(modListIn('D:\\Zomboid\\')).toBe('D:\\Zomboid\\mods\\default.txt');
    expect(modListIn('/home/x/Zomboid')).toBe('/home/x/Zomboid/mods/default.txt');
  });

  it('auto-detect asks which folder when it finds several, and never blanks the chosen one', () => {
    const now = paths({ pz_install_dir: 'C:\\Game', user_zomboid_dir: 'D:\\Mine\\Zomboid', mod_list_ini_path: 'D:\\Mine\\Zomboid\\mods\\default.txt', is_valid: true });
    const first = paths({ pz_install_dir: 'E:\\Game', user_zomboid_dir: 'C:\\U\\Zomboid', mod_list_ini_path: 'C:\\U\\Zomboid\\mods\\default.txt' });
    const several = autoDetected(now, first, ['C:\\U\\Zomboid', 'C:\\U\\Documents\\Zomboid']);
    expect(several.choose).toEqual(['C:\\U\\Zomboid', 'C:\\U\\Documents\\Zomboid']);
    expect(several.paths).toEqual({ ...first, user_zomboid_dir: now.user_zomboid_dir, mod_list_ini_path: now.mod_list_ini_path });
    expect(autoDetected(now, first, ['C:\\U\\Zomboid'])).toEqual({ paths: first, choose: [] });
    const none = autoDetected(now, paths({ pz_install_dir: 'E:\\Game' }), []);
    expect(none).toEqual({ paths: paths({ pz_install_dir: 'E:\\Game', user_zomboid_dir: now.user_zomboid_dir, mod_list_ini_path: now.mod_list_ini_path }), choose: [] });
  });

  it('moves the mod list with a Zomboid folder picked in Settings', () => {
    const before = paths({ pz_install_dir: 'C:\\Game', user_zomboid_dir: 'C:\\A\\Zomboid', mod_list_ini_path: 'C:\\A\\Zomboid\\mods\\default.txt' });
    expect(withPickedFolder(before, 'user_zomboid_dir', 'D:\\B\\Zomboid')).toEqual({ ...before, user_zomboid_dir: 'D:\\B\\Zomboid', mod_list_ini_path: 'D:\\B\\Zomboid\\mods\\default.txt' });
    expect(withPickedFolder(before, 'pz_install_dir', 'E:\\Game')).toEqual({ ...before, pz_install_dir: 'E:\\Game' });
  });
});

const GAME = 'C:\\Game';
const HOME_Z = 'C:\\Users\\x\\Zomboid';
const DOCS_Z = 'C:\\Users\\x\\Documents\\Zomboid';
const MOVED_Z = 'E:\\Zomboid';

type Pc = { disk: string[]; file: StudioPathsUI | null; cached: StudioPathsUI | null; candidates: string[]; gameFound: boolean };

const opened = async (pc: Pc) => {
  const there = (dir: string) => !!dir.trim() && pc.disk.includes(dir);
  let file = pc.file;
  const validate = async (p: StudioPathsUI) => {
    const v = { ...p, is_valid: there(p.pz_install_dir) && there(p.user_zomboid_dir) };
    if (there(p.user_zomboid_dir)) file = v;
    return v;
  };
  const detected = paths({
    pz_install_dir: pc.gameFound ? GAME : '',
    user_zomboid_dir: pc.candidates[0] ?? '',
    mod_list_ini_path: pc.candidates[0] ? modListIn(pc.candidates[0]) : '',
  });
  const win = await openingPaths({
    saved: pc.file,
    cached: pc.cached,
    validate,
    detect: async () => detected,
    candidates: async () => pc.candidates,
    save: validate,
  });
  const savedChoice = file?.user_zomboid_dir ?? '';
  const shown = savedChoice.trim() ? savedChoice : win.user_zomboid_dir;
  const notice: ZomboidFolderState = !shown.trim()
    ? { state: 'not_chosen', path: '', candidates: pc.candidates }
    : there(shown)
      ? { state: 'chosen', path: shown, candidates: [] }
      : { state: 'missing', path: shown, candidates: [] };
  return { window: win, savedChoice, notice };
};

const neverADeadEnd = (r: Awaited<ReturnType<typeof opened>>) => {
  if (r.notice.state === 'chosen') {
    expect(r.savedChoice).toBe(r.window.user_zomboid_dir);
  } else {
    expect(noticeShown(r.notice)).toBe(true);
  }
};

describe('a Studio from before the folder was saved opens chosen, asks or says, never stuck', () => {
  it('the choice only in the window: there, with or without the game folder, it is saved as chosen', async () => {
    for (const install of [GAME, '']) {
      const r = await opened({ disk: [GAME, MOVED_Z], file: null, cached: paths({ pz_install_dir: install, user_zomboid_dir: MOVED_Z }), candidates: [], gameFound: true });
      expect(r.notice.state).toBe('chosen');
      expect(r.savedChoice).toBe(MOVED_Z);
      neverADeadEnd(r);
    }
  });

  it('the choice only in the window and gone: it is said, never swapped for a detected folder', async () => {
    const r = await opened({ disk: [GAME, HOME_Z], file: null, cached: paths({ pz_install_dir: GAME, user_zomboid_dir: MOVED_Z }), candidates: [HOME_Z], gameFound: true });
    expect(r.notice).toEqual({ state: 'missing', path: MOVED_Z, candidates: [] });
    expect(r.window.user_zomboid_dir).toBe(MOVED_Z);
    expect(r.savedChoice).toBe('');
    neverADeadEnd(r);
  });

  it('the saved folder gone: it is said, even with a working one in the window', async () => {
    const file = paths({ pz_install_dir: GAME, user_zomboid_dir: MOVED_Z, is_valid: true });
    const r = await opened({ disk: [GAME, HOME_Z], file, cached: paths({ pz_install_dir: GAME, user_zomboid_dir: HOME_Z }), candidates: [HOME_Z], gameFound: true });
    expect(r.notice).toEqual({ state: 'missing', path: MOVED_Z, candidates: [] });
    neverADeadEnd(r);
  });

  it('saved folders without a Zomboid folder: one found is chosen, the saved game folder kept when none is found', async () => {
    const r = await opened({ disk: ['D:\\Game', HOME_Z], file: paths({ pz_install_dir: 'D:\\Game' }), cached: null, candidates: [HOME_Z], gameFound: false });
    expect(r.notice.state).toBe('chosen');
    expect(r.window.pz_install_dir).toBe('D:\\Game');
    expect(r.window.is_valid).toBe(true);
    neverADeadEnd(r);
    const two = await opened({ disk: [GAME, HOME_Z, DOCS_Z], file: paths({ pz_install_dir: GAME }), cached: null, candidates: [HOME_Z, DOCS_Z], gameFound: true });
    expect(two.notice.state).toBe('not_chosen');
    neverADeadEnd(two);
  });

  it('only a game folder in the window: the one Zomboid folder found is chosen, the game folder kept', async () => {
    const r = await opened({ disk: ['D:\\Game', HOME_Z], file: null, cached: paths({ pz_install_dir: 'D:\\Game' }), candidates: [HOME_Z], gameFound: false });
    expect(r.savedChoice).toBe(HOME_Z);
    expect(r.window.pz_install_dir).toBe('D:\\Game');
    neverADeadEnd(r);
  });

  it('never saved, working by detection: one folder is saved as chosen, several are asked about', async () => {
    for (const gameFound of [true, false]) {
      const r = await opened({ disk: [GAME, HOME_Z], file: null, cached: null, candidates: [HOME_Z], gameFound });
      expect(r.savedChoice).toBe(HOME_Z);
      neverADeadEnd(r);
    }
    const several = await opened({ disk: [GAME, HOME_Z, DOCS_Z], file: null, cached: null, candidates: [HOME_Z, DOCS_Z], gameFound: true });
    expect(several.window.user_zomboid_dir).toBe('');
    expect(several.notice).toEqual({ state: 'not_chosen', path: '', candidates: [HOME_Z, DOCS_Z] });
    neverADeadEnd(several);
  });

  it('a first run that finds no Zomboid folder reads none and saves none', async () => {
    const r = await opened({ disk: [GAME], file: null, cached: null, candidates: [], gameFound: true });
    expect(r.window.user_zomboid_dir).toBe('');
    expect(r.window.mod_list_ini_path).toBe('');
    expect(r.savedChoice).toBe('');
    expect(r.notice.state).toBe('not_chosen');
  });
});
