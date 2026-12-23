import type { StudioPathsUI, ZomboidFolderState } from '../types';

export const noticeShown = (folder: ZomboidFolderState | null): folder is ZomboidFolderState =>
  !!folder && (folder.state === 'missing' || (folder.state === 'not_chosen' && folder.candidates.length > 1));

export const knownPaths = (saved: StudioPathsUI | null, cached: StudioPathsUI | null): StudioPathsUI | null => {
  if (saved && saved.user_zomboid_dir.trim()) return saved;
  if (cached && cached.user_zomboid_dir.trim()) return cached;
  return null;
};

export const withEarlierInstall = (detected: StudioPathsUI, earlier: StudioPathsUI | null): StudioPathsUI => {
  if (!earlier || detected.pz_install_dir || !earlier.pz_install_dir.trim()) return detected;
  return { ...detected, pz_install_dir: earlier.pz_install_dir, workshop_dir: detected.workshop_dir || earlier.workshop_dir };
};

export const firstRunPaths = (detected: StudioPathsUI, candidates: string[]): { paths: StudioPathsUI; keep: boolean } => {
  if (candidates.length > 1) return { paths: { ...detected, user_zomboid_dir: '', mod_list_ini_path: '', is_valid: false }, keep: false };
  return { paths: detected, keep: candidates.length === 1 && !!detected.user_zomboid_dir.trim() };
};

export type OpeningIo = {
  saved: StudioPathsUI | null;
  cached: StudioPathsUI | null;
  validate: (paths: StudioPathsUI) => Promise<StudioPathsUI>;
  detect: () => Promise<StudioPathsUI>;
  candidates: () => Promise<string[]>;
  save: (paths: StudioPathsUI) => Promise<StudioPathsUI>;
};

export const openingPaths = async (io: OpeningIo): Promise<StudioPathsUI> => {
  const known = knownPaths(io.saved, io.cached);
  if (known) return await io.validate(known);
  const first = firstRunPaths(withEarlierInstall(await io.detect(), io.saved ?? io.cached), await io.candidates());
  return first.keep ? await io.save(first.paths) : first.paths;
};

export const modListIn = (folder: string): string => {
  const sep = folder.includes('\\') ? '\\' : '/';
  const base = folder.replace(/[\\/]+$/, '');
  return `${base}${sep}mods${sep}default.txt`;
};

export const autoDetected = (current: StudioPathsUI, detected: StudioPathsUI, candidates: string[]): { paths: StudioPathsUI; choose: string[] } => {
  if (candidates.length === 1 && detected.user_zomboid_dir.trim()) return { paths: detected, choose: [] };
  const kept = { ...detected, user_zomboid_dir: current.user_zomboid_dir, mod_list_ini_path: current.mod_list_ini_path };
  return { paths: kept, choose: candidates.length > 1 ? candidates : [] };
};

export const withPickedFolder = (paths: StudioPathsUI, field: keyof StudioPathsUI, folder: string): StudioPathsUI =>
  field === 'user_zomboid_dir' ? { ...paths, user_zomboid_dir: folder, mod_list_ini_path: modListIn(folder) } : { ...paths, [field]: folder };
