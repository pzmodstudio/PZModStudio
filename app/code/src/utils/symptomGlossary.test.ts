import { describe, expect, it } from 'vitest';
import GLOSSARY from './symptomGlossary.json';
import { chipOfSymptom, symptomKinds, SYMPTOM_KINDS } from './symptomGlossary';

const LANGS = ['es', 'en', 'pt', 'fr', 'de', 'ru', 'zh'];

describe('the symptom glossary', () => {
  it('has words in every language of the app for every kind', () => {
    const kinds = GLOSSARY.kinds as Record<string, { words: Record<string, string[]> }>;
    for (const k of SYMPTOM_KINDS) for (const l of LANGS) expect(kinds[k].words[l]?.length ?? 0, `${k} ${l}`).toBeGreaterThan(0);
  });
  it.each([
    ['se me crashea todo el tiempo', 'crash'],
    ['el juego no arranca', 'failed_to_start'],
    ['laguea mucho desde ayer', 'slow'],
    ['se traba al cargar la partida', 'load'],
    ['Se cierra solo!', 'crash'],
    ["won't launch after the update", 'failed_to_start'],
    ['o jogo fecha sozinho', 'crash'],
    ['ça rame en ville', 'slow'],
    ['Das Spiel stürzt ab', 'crash'],
    ['игра вылетает', 'crash'],
    ['一直加载', 'load'],
    ['se tilda y no responde', 'freeze'],
    ['me tira error rojo', 'error'],
  ])('"%s" is %s', (text, kind) => {
    expect(symptomKinds(text)[0]).toBe(kind);
  });
  it('a longer phrase wins and short words are whole words', () => {
    expect(symptomKinds('se traba al cargar')).toEqual(['load']);
    expect(symptomKinds('se traba')).toEqual(['freeze']);
    expect(symptomKinds('rampa')).toEqual([]);
    expect(symptomKinds('no arranca y despues laguea')).toEqual(['failed_to_start', 'slow']);
    expect(chipOfSymptom('load')).toBe('slow');
  });
});

describe('each symptom leads to its chip', () => {
  it.each([
    ['laguea', 'slow'],
    ['se traba al cargar', 'slow'],
    ['se cierra solo', 'crash'],
    ["the game won't launch", 'crash'],
    ['вылетает', 'crash'],
    ['ça rame', 'slow'],
    ['o jogo fecha sozinho', 'crash'],
    ['se tilda', 'crash'],
  ])('"%s" leads to %s', (text, chip) => {
    expect(chipOfSymptom(symptomKinds(text)[0])).toBe(chip);
  });
});
