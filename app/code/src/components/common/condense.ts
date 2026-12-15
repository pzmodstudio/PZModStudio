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

/**
 * A comma-separated list of names, as the backend or an older text gives it, back into names
 * (empty parts dropped, spaces trimmed), so it can be drawn as chips.
 */
export const splitNames = (list: string): string[] =>
  list
    .split(/[,，、]/)
    .map((s) => s.trim())
    .filter(Boolean);

/**
 * The first sentence of a long text, for a line that must stay short, and the rest for "Details".
 * A sentence ends at . ! ? or 。 followed by a space or the end; a dot inside a version (42.23) or a
 * file name (mod.info) is not an end.
 */
export const firstSentence = (text: string): { head: string; rest: string } => {
  const all = text.trim();
  const m = /^([\s\S]*?(?:[.!?](?=\s|$)|。))\s*/.exec(all);
  if (!m) return { head: all, rest: '' };
  return { head: m[1].trim(), rest: all.slice(m[0].length).trim() };
};
