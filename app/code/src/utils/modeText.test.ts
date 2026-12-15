import i18next from 'i18next';
import { describe, expect, it } from 'vitest';
import { detailsOpenByDefault, modeContext } from './modeText';

describe('modeText', () => {
  it('picks the context of each mode', () => {
    expect(modeContext('simple', true)).toBe('simple');
    expect(modeContext('advanced', false)).toBeUndefined();
    expect(modeContext('advanced', true)).toBe('dev');
  });

  it('opens details only in Dev', () => {
    expect(detailsOpenByDefault('simple', true)).toBe(false);
    expect(detailsOpenByDefault('advanced', false)).toBe(false);
    expect(detailsOpenByDefault('advanced', true)).toBe(true);
  });

  it('falls back to the base key when a mode has no text of its own', async () => {
    const i = i18next.createInstance();
    await i.init({ lng: 'en', resources: { en: { translation: { a: { b: 'Base', b_simple: 'Plain', c_one: '{{count}} mod', c_other: '{{count}} mods', c_simple_other: '{{count}} mods here' } } } } });
    expect(i.t('a.b', { context: 'simple' })).toBe('Plain');
    expect(i.t('a.b', { context: 'dev' })).toBe('Base');
    expect(i.t('a.b', { context: undefined })).toBe('Base');
    expect(i.t('a.c', { context: 'simple', count: 2 })).toBe('2 mods here');
    expect(i.t('a.c', { context: 'dev', count: 1 })).toBe('1 mod');
  });
});
