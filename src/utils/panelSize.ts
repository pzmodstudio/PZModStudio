/** Sizes of the panels a player drags (the Monitor's log/cards split, the Live panel's height). */

export const clampSize = (value: number, min: number, max: number): number => {
  if (!Number.isFinite(value)) return min;
  // A window too small for both limits: the minimum wins, nothing collapses.
  if (max < min) return min;
  return Math.min(max, Math.max(min, value));
};

/** A size kept in localStorage: null when missing or not a number (the default is used then). */
export const parseStoredSize = (raw: string | null | undefined, min: number, max: number): number | null => {
  if (raw == null || raw.trim() === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return clampSize(n, min, max);
};

/**
 * The first panel's share (percent) of a split `total` px wide when it is `px` wide, keeping at
 * least `minA` px for it and `minB` px for the other one.
 */
export const splitPercent = (px: number, total: number, minA: number, minB: number): number => {
  if (!(total > 0)) return 50;
  const a = clampSize(px, minA, total - minB);
  return Math.round((a / total) * 1000) / 10;
};
