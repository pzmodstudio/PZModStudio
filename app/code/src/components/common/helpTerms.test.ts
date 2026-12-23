import { describe, expect, it } from 'vitest';
import en from '../../locales/en.json';
import es from '../../locales/es.json';
import de from '../../locales/de.json';
import ru from '../../locales/ru.json';
import { ScreenThing, isMatchableTerm, labelsOf, matchTerm, normalizeTerm, uiLinkTexts } from './helpTerms';

/** An element as the scan reads it. */
const el = (attrs: Record<string, string>, text = '') => ({ getAttribute: (n: string) => attrs[n] ?? null, textContent: text });
const thing = (id: string | undefined, name: string, a: Record<string, string>, text = ''): ScreenThing<string> => ({ id, el: name, labels: labelsOf(el(a, text)) });

describe('normalizeTerm', () => {
  it('ignores case, accents, ellipsis, counts and the symbols around a label', () => {
    expect(normalizeTerm('Configuración')).toBe('configuracion');
    expect(normalizeTerm('CONFIGURACION')).toBe('configuracion');
    expect(normalizeTerm('Versions…')).toBe('versions');
    expect(normalizeTerm('Load-order rules...')).toBe('load-order rules');
    expect(normalizeTerm('Fix all (3)')).toBe('fix all');
    expect(normalizeTerm('More filters 2')).toBe('more filters');
    expect(normalizeTerm('← Earlier')).toBe('earlier');
    expect(normalizeTerm('Later →')).toBe('later');
    expect(normalizeTerm('  Profile\'s   mods ')).toBe("profile's mods");
    expect(normalizeTerm('Установить .zip / .7z')).toBe('установить .zip / .7z');
    expect(normalizeTerm('安装 .zip / .7z')).toBe('安装 .zip / .7z');
  });
  it('leaves out words too short or without letters', () => {
    for (const t of ['i', '✓', '—', '+N', '42']) expect(isMatchableTerm(normalizeTerm(t)), t).toBe(false);
    expect(isMatchableTerm(normalizeTerm('On'))).toBe(true);
    expect(isMatchableTerm(normalizeTerm('设置'))).toBe(true);
  });
});

describe('labelsOf', () => {
  it('reads the aria-label, the first line of the title, the placeholder and short visible text', () => {
    expect(labelsOf(el({ 'aria-label': 'Undo' }))).toEqual(['undo']);
    expect(labelsOf(el({ title: 'Auto-Sort\nPuts each mod after what it needs' }, 'Auto-Sort'))).toEqual(['auto-sort']);
    expect(labelsOf(el({ placeholder: 'Search mods…' }))).toEqual(['search mods']);
  });
  it('does not take a card or a row (long text) for a label', () => {
    expect(labelsOf(el({}, 'A long card text that explains a whole mod with its author, size, date and more words'))).toEqual([]);
  });
});

describe('matchTerm', () => {
  const links = uiLinkTexts(['Press [Auto-Sort](ui:modlist.autosort) or [Fix all](ui:health.fixAll).', 'Open [Configuración](ui:shell.settings).']);
  const screen = [
    thing(undefined, 'loose-refresh', {}, 'Refresh'),
    thing('modlist.undo', 'undo-button', { 'aria-label': 'Undo' }),
    thing(undefined, 'other-undo', {}, 'Undo'),
    thing('browse.install', 'install', { title: 'Install a mod you downloaded' }, 'Install .zip / .7z'),
  ];

  it("follows the help's own links first, even when the thing is not on screen", () => {
    expect(matchTerm('Auto-Sort', links, [])).toEqual({ id: 'modlist.autosort' });
    expect(matchTerm('fix all', links, screen)).toEqual({ id: 'health.fixAll' });
  });
  it('matches without case or accents, in any language', () => {
    expect(matchTerm('CONFIGURACION', links, [])).toEqual({ id: 'shell.settings' });
    expect(matchTerm('configuración', links, [])).toEqual({ id: 'shell.settings' });
  });
  it('prefers an element with a data-help id to a loose one of the same label', () => {
    expect(matchTerm('Undo', links, screen)).toEqual({ id: 'modlist.undo' });
  });
  it('points at a loose element when nothing marked has the label', () => {
    expect(matchTerm('Refresh', links, screen)).toEqual({ el: 'loose-refresh' });
    expect(matchTerm('Install .zip / .7z', links, screen)).toEqual({ id: 'browse.install' });
  });
  it('uses the visible control instead of a similarly named link on another screen', () => {
    const local = [thing('hub.card', 'card', {}, 'Live')];
    expect(matchTerm('Live', uiLinkTexts(['[Live](ui:health.live)']), local)).toEqual({ id: 'hub.card' });
  });
  it('does not guess between conflicting page links or duplicate controls', () => {
    expect(uiLinkTexts(['[Live](ui:health.live)', '[Live](ui:home.live)']).has('live')).toBe(false);
    expect(matchTerm('Undo', links, [...screen, thing('modlist.undo', 'second', {}, 'Undo')])).toBeNull();
  });
  it('stays plain bold when nothing matches', () => {
    expect(matchTerm('Groups: mine', links, screen)).toBeNull();
    expect(matchTerm('i', links, [thing(undefined, 'info', {}, 'i')])).toBeNull();
  });
  it('matches a label in each language the app speaks', () => {
    const label = (j: unknown) => (j as { browse: { installZip: string } }).browse.installZip;
    for (const lang of [en, es, de, ru]) {
      const s = [thing('browse.install', 'install', {}, label(lang))];
      expect(matchTerm(label(lang).toUpperCase(), new Map(), s)).toEqual({ id: 'browse.install' });
    }
  });
});
