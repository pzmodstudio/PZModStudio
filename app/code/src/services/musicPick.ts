export interface MusicTrack {
  id: string;
  name: string;
  file: string;
  loop: boolean;
  seconds: number;
  for: string[];
}

export interface MusicSettings {
  on: boolean;
  volume: number;
  track: string | null;
}

export const MUSIC_DEFAULT: MusicSettings = { on: false, volume: 30, track: null };

const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

export const parseMusicSettings = (raw: string | null): MusicSettings => {
  try {
    const v = raw ? (JSON.parse(raw) as Partial<MusicSettings>) : {};
    const volume = typeof v.volume === 'number' && Number.isFinite(v.volume) ? Math.round(Math.min(100, Math.max(0, v.volume))) : MUSIC_DEFAULT.volume;
    const track = typeof v.track === 'string' && SAFE_ID.test(v.track) ? v.track : null;
    return { on: v.on === true, volume, track };
  } catch {
    return { ...MUSIC_DEFAULT };
  }
};

const SAFE_FILE = /^[a-z0-9][a-z0-9-]*\.ogg$/;

export const parseMusic = (raw: unknown): MusicTrack[] => {
  const list = raw && typeof raw === 'object' ? (raw as { tracks?: unknown }).tracks : null;
  if (!Array.isArray(list)) return [];
  return list.flatMap((t): MusicTrack[] => {
    if (!t || typeof t !== 'object') return [];
    const v = t as Record<string, unknown>;
    if (typeof v.id !== 'string' || typeof v.file !== 'string' || !SAFE_FILE.test(v.file)) return [];
    const seconds = typeof v.seconds === 'number' && Number.isFinite(v.seconds) && v.seconds > 0 ? v.seconds : 0;
    const uses = Array.isArray(v.for) ? v.for.filter((f): f is string => typeof f === 'string') : [];
    const name = typeof v.name === 'string' && v.name.trim() ? v.name.trim().slice(0, 60) : v.id;
    return [{ id: v.id, name, file: v.file, loop: v.loop === true, seconds, for: uses }];
  });
};

export const playlist = (tracks: MusicTrack[]): MusicTrack[] => tracks.filter((t) => t.loop);

export const currentTrack = (tracks: MusicTrack[], chosen: string | null): MusicTrack | null => {
  const list = playlist(tracks);
  return list.find((t) => t.id === chosen) ?? list[0] ?? null;
};

export const stepTrack = (tracks: MusicTrack[], chosen: string | null, step: 1 | -1): string | null => {
  const list = playlist(tracks);
  if (!list.length) return null;
  const at = Math.max(0, list.findIndex((t) => t.id === chosen));
  return list[(at + step + list.length) % list.length].id;
};

export const loopWindow = (duration: number, seconds: number): { start: number; end: number } => ({
  start: 0,
  end: seconds > 0 && seconds < duration ? seconds : duration,
});

export const musicGain = (volume: number): number => (Math.min(100, Math.max(0, volume)) / 100) ** 2 * 0.6;

export const musicWanted = (s: MusicSettings, front: boolean, game: string | null): boolean =>
  s.on && s.volume > 0 && front && (game === null || game === 'closed');
