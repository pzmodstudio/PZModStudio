import { invoke } from '@tauri-apps/api/core';
import type { StudioPathsUI } from '../components/settings/SettingsModule';

/**
 * The Studio's media folder (src-tauri/src/media.rs): every picture and sound the player adds is
 * copied there, the file they picked is only read. One folder per kind; what was picked before
 * stays for reuse until removed (to the folder's bin).
 */
export const MEDIA_KINDS = ['backgrounds', 'modules', 'screens', 'windows', 'groups', 'sounds', 'fonts', 'themes', 'kits', 'exports'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

/** Kinds with a gallery (files the player picked); the others are only folders for now. */
export const GALLERY_KINDS: MediaKind[] = ['backgrounds', 'modules', 'screens', 'windows', 'groups', 'sounds'];

export interface MediaKindInfo {
  kind: MediaKind;
  dir: string;
  files: number;
  bytes: number;
}

export interface MediaInfo {
  folder: string;
  default_folder: string;
  chosen: boolean;
  files: number;
  bytes: number;
  kinds: MediaKindInfo[];
  bin_files: number;
  bin_bytes: number;
  unused: number;
}

export interface MediaFile {
  name: string;
  path: string;
  bytes: number;
  studio_made: boolean;
  original: string;
  added_at: number;
  /** `background`, `modules/<ID>`, `windows/<key>`, `sounds/<kind>`, `group:<name>`. */
  used_by: string[];
}

export interface MediaBinFile {
  id: string;
  kind: string;
  name: string;
  bytes: number;
  at: number;
}

export interface MediaMovePlan {
  from: string;
  to: string;
  files: number;
  bytes: number;
  free_bytes: number | null;
  unchanged: boolean;
  refused: string | null;
}

export interface MediaMoveOutcome {
  from: string;
  to: string;
  files: number;
  bytes: number;
  unchanged: boolean;
  old_left: string | null;
}

/** A font the player added for the app's text (media folder `fonts`). */
export interface OwnFont {
  name: string;
  original: string;
  data_url: string;
}

export interface OwnSound {
  kind: string;
  name: string;
  data_url: string;
}

/** A size said plainly: KB under a megabyte, MB with one decimal under ten. */
export const mediaSize = (bytes: number): string => {
  if (bytes < 1024 * 1024) return `${Math.max(bytes > 0 ? 1 : 0, Math.round(bytes / 1024))} KB`;
  const mb = bytes / (1024 * 1024);
  if (mb < 10) return `${mb.toFixed(1)} MB`;
  if (mb < 1024) return `${Math.round(mb)} MB`;
  return `${(mb / 1024).toFixed(1)} GB`;
};

/** Removable here: the Studio copied it in and nothing uses it now. */
export const canRemoveMedia = (f: MediaFile): boolean => f.studio_made && f.used_by.length === 0;

/** What uses a file, in words the player knows: the background, a module, a window, a group, a sound. */
export const mediaUse = (use: string): { what: 'background' | 'module' | 'screen' | 'window' | 'group' | 'sound' | 'unknown'; name: string } => {
  if (use === 'background') return { what: 'background', name: '' };
  if (use.startsWith('group:')) return { what: 'group', name: use.slice(6) === '?' ? '' : use.slice(6) };
  const [place, ...rest] = use.split('/');
  const name = rest.join('/');
  const map: Record<string, 'module' | 'screen' | 'window' | 'sound'> = { modules: 'module', screens: 'screen', windows: 'window', sounds: 'sound' };
  return { what: map[place] ?? 'unknown', name };
};

export const MediaService = {
  info: (paths?: StudioPathsUI): Promise<MediaInfo> => invoke<MediaInfo>('media_info_cmd', { paths: paths ?? null }),
  list: (kind: MediaKind): Promise<MediaFile[]> => invoke<MediaFile[]>('media_list_cmd', { kind }),
  dataUrl: (kind: MediaKind, name: string): Promise<string> => invoke<string>('media_data_url_cmd', { kind, name }),
  remove: (kind: MediaKind, name: string): Promise<void> => invoke('media_remove_cmd', { kind, name }),
  tidy: (): Promise<number> => invoke<number>('media_tidy_cmd'),
  bin: (): Promise<MediaBinFile[]> => invoke<MediaBinFile[]>('media_bin_cmd'),
  restore: (id: string): Promise<void> => invoke('media_restore_cmd', { id }),
  emptyBin: (): Promise<number> => invoke<number>('media_empty_bin_cmd'),
  openFolder: (kind?: MediaKind): Promise<void> => invoke('media_open_folder_cmd', { kind: kind ?? null }),
  movePlan: (paths: StudioPathsUI, chosen: string): Promise<MediaMovePlan> => invoke<MediaMovePlan>('media_move_plan_cmd', { paths, chosen }),
  move: (paths: StudioPathsUI, chosen: string): Promise<MediaMoveOutcome> => invoke<MediaMoveOutcome>('media_move_cmd', { paths, chosen }),
  soundSet: (kind: string, source: string): Promise<string> => invoke<string>('ui_sound_set_cmd', { kind, source }),
  soundClear: (kind: string): Promise<void> => invoke('ui_sound_clear_cmd', { kind }),
  sounds: (): Promise<OwnSound[]> => invoke<OwnSound[]>('ui_sounds_cmd'),
  fontAdd: (source: string): Promise<OwnFont> => invoke<OwnFont>('ui_font_add_cmd', { source }),
  fontRemove: (name: string): Promise<void> => invoke('ui_font_remove_cmd', { name }),
  fonts: (): Promise<OwnFont[]> => invoke<OwnFont[]>('ui_fonts_cmd'),
};
