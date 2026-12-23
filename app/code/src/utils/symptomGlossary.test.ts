import { describe, expect, it } from 'vitest';
import GLOSSARY from './symptomGlossary.json';

const LANGS = ['es', 'en', 'pt', 'fr', 'de', 'ru', 'zh'];
const KINDS = ['crash', 'failed_to_start', 'load', 'slow', 'freeze', 'oom', 'error'];
const CHIPS = ['crash', 'slow', 'errors'];

describe('the symptom glossary', () => {
  const kinds = GLOSSARY.kinds as Record<string, { chip: string; words: Record<string, string[]> }>;
  it('has every kind and only those', () => {
    expect(Object.keys(kinds).sort()).toEqual([...KINDS].sort());
  });
  it('has words in every language of the app for every kind', () => {
    for (const k of KINDS) for (const l of LANGS) expect(kinds[k].words[l]?.length ?? 0, `${k} ${l}`).toBeGreaterThan(0);
  });
  it('leads each kind to a chip', () => {
    for (const k of KINDS) expect(CHIPS, k).toContain(kinds[k].chip);
  });
});
