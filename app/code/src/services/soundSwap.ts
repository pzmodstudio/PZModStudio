import { localStore } from './localStore';
import { SOUND_KINDS, type SoundKind } from './soundKinds';

export const SWAPPABLE: SoundKind[] = ['key-press', 'key-select', 'slide-on', 'slide-off', 'lcd-tick', 'tape', 'tab', 'toggle-on', 'toggle-off', 'menu-pick', 'scan'];
export const SWAP_CHOICES: SoundKind[] = ['click', 'menu-pick', 'tab', 'toggle-on', 'toggle-off', 'key-press', 'key-select', 'slide-on', 'slide-off', 'lcd-tick', 'tape', 'drop', 'scan'];

export type SwapPick = SoundKind | 'own' | 'none';
export type SoundSwaps = Partial<Record<SoundKind, SwapPick>>;

export const SWAP_DEFAULT: SoundSwaps = { 'key-press': 'click', 'key-select': 'menu-pick' };

const validPick = (v: unknown): v is SwapPick => v === 'own' || v === 'none' || (SOUND_KINDS as readonly unknown[]).includes(v);

export const parseSwaps = (raw: string | null): SoundSwaps => {
  const out: SoundSwaps = { ...SWAP_DEFAULT };
  try {
    const v = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    for (const kind of SWAPPABLE) if (validPick(v[kind])) out[kind] = v[kind] as SwapPick;
  } catch {
    return { ...SWAP_DEFAULT };
  }
  return out;
};

export const pickOf = (kind: SoundKind, swaps: SoundSwaps): SwapPick => swaps[kind] ?? 'own';

const sameAsDefault = (v: SoundSwaps) => SWAPPABLE.every((k) => pickOf(k, v) === pickOf(k, SWAP_DEFAULT));

export const swapStore = localStore<SoundSwaps>('pz.soundSwap', parseSwaps, sameAsDefault);

export const swapKind = (kind: SoundKind, swaps: SoundSwaps): SoundKind | null => {
  if (!SWAPPABLE.includes(kind)) return kind;
  const pick = pickOf(kind, swaps);
  return pick === 'own' ? kind : pick === 'none' ? null : pick;
};
