export type TextSizeKey = 'up' | 'down' | 'reset';

interface KeyLike {
  key?: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

const UP_KEYS = new Set(['+', '=']);
const DOWN_KEYS = new Set(['-', '_']);
const UP_CODES = new Set(['NumpadAdd', 'Equal']);
const DOWN_CODES = new Set(['NumpadSubtract', 'Minus']);
const RESET_CODES = new Set(['Digit0', 'Numpad0']);

export const TEXT_STEP = 10;

export const textSizeKey = (e: KeyLike): TextSizeKey | null => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  const key = e.key ?? '';
  const code = e.code ?? '';
  if (UP_KEYS.has(key) || UP_CODES.has(code)) return 'up';
  if (DOWN_KEYS.has(key) || DOWN_CODES.has(code)) return 'down';
  if (key === '0' || RESET_CODES.has(code)) return 'reset';
  return null;
};

export const nextTextSize = (size: number, key: TextSizeKey, limits: readonly [number, number], normal: number): number => {
  if (key === 'reset') return normal;
  const [low, high] = limits;
  const grid = key === 'up' ? Math.floor(size / TEXT_STEP) * TEXT_STEP + TEXT_STEP : Math.ceil(size / TEXT_STEP) * TEXT_STEP - TEXT_STEP;
  return Math.min(high, Math.max(low, grid));
};
