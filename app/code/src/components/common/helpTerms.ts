/**
 * Bold words in the help that name something on screen: `**Auto-Sort**` points at the Auto-Sort
 * button when one shows. A term matches a label (visible text, aria-label, title, placeholder) of an
 * element on screen, or the text of a `[text](ui:id)` link of the help pages in the same language,
 * ignoring case, accents, an ellipsis, a count and the symbols around it.
 */

/** A term or label reduced to what is compared: lower case, no accents, no symbols at the ends, no count. */
export const normalizeTerm = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/…|\.{3}/g, ' ')
    // a count the label carries: "Fix all (3)", "More filters 2"
    .replace(/\(\s*\d+\s*\)/g, ' ')
    .replace(/\s+\d+$/u, '')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Too short or without letters ("i", "✓", "—", "N"): never matched, it would light anything. */
export const isMatchableTerm = (norm: string): boolean => norm.length >= 2 && /\p{L}/u.test(norm) && norm.length <= 60;

export const uiLinkTexts = (pages: string[]): Map<string, string> => {
  const out = new Map<string, string>();
  const ambiguous = new Set<string>();
  for (const page of pages)
    for (const m of page.matchAll(/\[([^\]]+)\]\(ui:([\w.-]+)\)/g)) {
      const n = normalizeTerm(m[1]);
      if (!isMatchableTerm(n) || ambiguous.has(n)) continue;
      if (out.has(n) && out.get(n) !== m[2]) {
        ambiguous.add(n);
        out.delete(n);
      } else out.set(n, m[2]);
    }
  return out;
};

/** What an element shows of itself, read the way a player reads it. */
export interface LabelSource {
  getAttribute(name: string): string | null;
  textContent: string | null;
}
/** Longer text is a container (a card, a row), not a label. */
const MAX_TEXT = 60;

export const labelsOf = (el: LabelSource): string[] => {
  const out: string[] = [];
  for (const a of ['aria-label', 'title', 'placeholder', 'data-menu-label']) {
    const v = el.getAttribute(a);
    // a title often says more after the name: its first line is the name
    if (v) out.push(v.split('\n')[0]);
  }
  const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (text && text.length <= MAX_TEXT) out.push(text);
  return [...new Set(out.map(normalizeTerm).filter(isMatchableTerm))];
};

/** One thing on screen a term can point at: a `data-help` id, or (without one) the element itself. */
export interface ScreenThing<E = unknown> {
  id?: string;
  el: E;
  labels: string[];
}

/** Where a bold term points: an id (lit, or a hint where it lives), or an element on screen. */
export type TermHit<E = unknown> = { id: string; el?: undefined } | { id?: undefined; el: E };

export const matchTerm = <E>(term: string, links: Map<string, string>, screen: ScreenThing<E>[]): TermHit<E> | null => {
  const n = normalizeTerm(term);
  if (!isMatchableTerm(n)) return null;
  const matches = screen.filter((s) => s.labels.includes(n));
  const marked = matches.filter((s) => s.id);
  const linked = links.get(n);
  const preferred = marked.filter((s) => s.id === linked);
  const candidates = preferred.length ? preferred : marked.length ? marked : matches;
  if (candidates.length === 1) {
    const hit = candidates[0];
    return hit.id ? { id: hit.id } : { el: hit.el };
  }
  return !candidates.length && linked ? { id: linked } : null;
};
