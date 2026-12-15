export const SOUND_KINDS = [
  'hover', 'click', 'toggle-on', 'toggle-off', 'sub-in', 'sub-out', 'open', 'close', 'success', 'error', 'danger', 'notify',
  'menu-open', 'menu-pick', 'tab', 'drag', 'drop', 'dialog-open', 'dialog-close', 'game-start', 'game-closed', 'download-done',
  'key-press', 'key-select', 'slide-on', 'slide-off', 'scan', 'scan-loop', 'lcd-tick', 'tape', 'crt-on', 'game-crashed',
  'stinger-win', 'stinger-lose', 'stinger-notify', 'stinger-level-up',
] as const;
export type SoundKind = (typeof SOUND_KINDS)[number];

export const PACKS = ['classic', 'glass', 'survival'] as const;
export type PackName = (typeof PACKS)[number];

const LEGACY: Record<string, SoundKind> = { subIn: 'sub-in', subOut: 'sub-out' };

export const soundKindOf = (kind: string): SoundKind | null =>
  LEGACY[kind] ?? ((SOUND_KINDS as readonly string[]).includes(kind) ? (kind as SoundKind) : null);

export const packFor = (theme: string | null, kit: string | null): PackName =>
  kit && (PACKS as readonly string[]).includes(kit) ? (kit as PackName) : theme === 'survival' ? 'glass' : 'classic';

const FAST = 60;
const SHORT = 90;
const SLOW = 250;
const LONG = 1500;
const STING = 2500;
export const GAP: Record<SoundKind, number> = {
  hover: 80, click: FAST, 'toggle-on': SHORT, 'toggle-off': SHORT, 'sub-in': SHORT, 'sub-out': SHORT, open: 120, close: 120,
  success: SLOW, error: SLOW, danger: 120, notify: LONG, 'menu-open': 120, 'menu-pick': FAST, tab: SHORT, drag: 120, drop: 120,
  'dialog-open': SLOW, 'dialog-close': SLOW, 'game-start': LONG, 'game-closed': LONG, 'download-done': LONG,
  'key-press': FAST, 'key-select': FAST, 'slide-on': SHORT, 'slide-off': SHORT, scan: SLOW, 'scan-loop': SLOW, 'lcd-tick': 45,
  tape: 120, 'crt-on': LONG, 'game-crashed': 5000,
  'stinger-win': STING, 'stinger-lose': STING, 'stinger-notify': STING, 'stinger-level-up': STING,
};
const ANY_GAP = 25;

export type LastPlayed = Partial<Record<SoundKind | 'any', number>>;

export const mayPlay = (kind: SoundKind, now: number, last: LastPlayed): boolean => {
  const k = last[kind];
  if (k !== undefined && now - k < GAP[kind]) return false;
  const a = last.any;
  return !(kind === 'hover' && a !== undefined && now - a < ANY_GAP);
};

export const pickTake = (count: number, previous: number | undefined, random: number): number => {
  if (count <= 1) return 0;
  if (previous === undefined || previous < 0 || previous >= count) return Math.min(count - 1, Math.floor(random * count));
  const step = 1 + Math.min(count - 2, Math.floor(random * (count - 1)));
  return (previous + step) % count;
};

export interface PackKind {
  files: string[];
  loop: boolean;
}

export const parsePack = (raw: unknown): Partial<Record<SoundKind, PackKind>> => {
  const out: Partial<Record<SoundKind, PackKind>> = {};
  const kinds = raw && typeof raw === 'object' ? (raw as { kinds?: unknown }).kinds : null;
  if (!kinds || typeof kinds !== 'object') return out;
  for (const [name, v] of Object.entries(kinds as Record<string, unknown>)) {
    const kind = soundKindOf(name);
    if (!kind || !v || typeof v !== 'object') continue;
    const files = (v as { files?: unknown }).files;
    const ok = Array.isArray(files) ? files.filter((f): f is string => typeof f === 'string' && /^[a-z0-9.-]+\.(wav|ogg)$/.test(f)) : [];
    if (ok.length) out[kind] = { files: ok, loop: (v as { loop?: unknown }).loop === true };
  }
  return out;
};
