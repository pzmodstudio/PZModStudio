/**
 * Short, scannable windows: the rules behind the folded lists and headlines (Condensed.tsx draws
 * them). Every fact stays one click away; only how much shows at first changes.
 */

/** Chips shown before "+N more" in a list of mod names. */
export const CHIP_MAX = 6;
/** Rows shown before "+N more" in a list of lines. */
export const ROW_MAX = 4;

/**
 * How many of `total` to show folded. All of them when hiding would save one or none: "+1 more"
 * takes the line it saves.
 */
export const foldAt = (total: number, max: number): number => (total <= max + 1 ? total : Math.max(0, max));

/** The part shown and how many wait behind "+N more"; `open` shows everything. */
export const splitShown = <T>(items: readonly T[], max: number, open = false): { shown: T[]; hidden: number } => {
  const n = open ? items.length : foldAt(items.length, max);
  return { shown: items.slice(0, n), hidden: items.length - n };
};

/** A headline from counts: the non-zero ones, in the order given, "Act: 2 · Good to know: 1". */
export const countsLine = (parts: readonly { label: string; count: number }[], sep = ' · '): string =>
  parts.filter((p) => p.count > 0).map((p) => `${p.label}: ${p.count}`).join(sep);
