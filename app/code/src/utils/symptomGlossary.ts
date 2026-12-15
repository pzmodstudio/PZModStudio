import GLOSSARY from './symptomGlossary.json';

export type SymptomKind = 'crash' | 'failed_to_start' | 'load' | 'slow' | 'freeze' | 'oom' | 'error';
export type SymptomChip = 'crash' | 'slow' | 'errors';

interface KindEntry {
  chip: SymptomChip;
  words: Record<string, string[]>;
}

const KINDS = GLOSSARY.kinds as unknown as Record<SymptomKind, KindEntry>;

export const SYMPTOM_KINDS = Object.keys(KINDS) as SymptomKind[];

const fold = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[¿¡]/g, '')
    .replace(/['’-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const CJK = /[぀-ヿ㐀-鿿]/;
const LETTER = /[\p{L}\p{N}]/u;

const KEYS: [string, SymptomKind][] = SYMPTOM_KINDS.flatMap((k) => Object.values(KINDS[k].words).flat().map((w) => [fold(w), k] as [string, SymptomKind]))
  .filter(([w], i, all) => all.findIndex(([o]) => o === w) === i)
  .sort((a, b) => [...b[0]].length - [...a[0]].length || (a[0] < b[0] ? -1 : 1));

const spans = (text: string, key: string): [number, number][] => {
  const cjk = CJK.test(key);
  const whole = !cjk && [...key].length <= 3;
  const out: [number, number][] = [];
  let at = text.indexOf(key);
  while (at >= 0) {
    const end = at + key.length;
    if (cjk || ((at === 0 || !LETTER.test(text[at - 1])) && (!whole || end >= text.length || !LETTER.test(text[end])))) out.push([at, end]);
    at = text.indexOf(key, at + 1);
  }
  return out;
};

export interface SymptomHit {
  kind: SymptomKind;
  words: string;
}

/** The symptoms a text names, in the order they appear; a longer phrase wins over the words inside it. */
export const symptomHits = (text: string): SymptomHit[] => {
  const t = fold(text);
  const taken: [number, number][] = [];
  const out: [number, SymptomHit][] = [];
  for (const [key, kind] of KEYS) {
    for (const [a, b] of spans(t, key)) {
      if (taken.some(([x, y]) => a < y && x < b)) continue;
      taken.push([a, b]);
      out.push([a, { kind, words: t.slice(a, b) }]);
    }
  }
  return out.sort((x, y) => x[0] - y[0]).map(([, h]) => h);
};

export const symptomKinds = (text: string): SymptomKind[] => [...new Set(symptomHits(text).map((h) => h.kind))];

export const chipOfSymptom = (kind: SymptomKind): SymptomChip => KINDS[kind].chip;

