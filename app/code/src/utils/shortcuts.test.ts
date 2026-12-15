import { describe, expect, it } from 'vitest';
import en from '../locales/en.json';
import { GROUPS, SHORTCUTS, comboText, focusKind, globalAction, isToggleKey, withKeys } from './shortcuts';
import { shortcutsMarkdown } from '../components/common/shortcutsPage';

const SRC = import.meta.glob('../**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const source = (at: string) => SRC[`../${at}`] ?? SRC[`./${at.replace(/^utils\//, '')}`];
const tr = (key: string) => key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], en) as string;
const key = (k: string, mods: Partial<{ ctrlKey: boolean; shiftKey: boolean; altKey: boolean; metaKey: boolean; code: string }> = {}) => ({
  key: k,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ...mods,
});
const at = (selector: string | null) => ({ closest: (s: string) => (selector && s.split(',').some((p) => p.trim().startsWith(selector)) ? {} : null) });

describe('the shortcut list', () => {
  it('has no key combination twice in the same place', () => {
    const seen = new Map<string, string>();
    const dup: string[] = [];
    for (const s of SHORTCUTS)
      for (const c of s.keys) {
        const k = `${s.scope}|${c.join('+')}`;
        if (seen.has(k)) dup.push(`${k}: ${seen.get(k)} / ${s.id}`);
        seen.set(k, s.id);
      }
    expect(dup).toEqual([]);
  });

  it('never gives an app-wide key a second meaning on a screen', () => {
    const appWide = new Set(SHORTCUTS.filter((s) => s.scope === 'app').flatMap((s) => s.keys.map((c) => c.join('+'))));
    const clash = SHORTCUTS.filter((s) => s.scope === 'modList').flatMap((s) => s.keys.map((c) => c.join('+'))).filter((c) => appWide.has(c));
    expect(clash).toEqual([]);
  });

  it('names a handler for every shortcut, and the handler is there', () => {
    const missing = SHORTCUTS.filter((s) => !source(s.at)?.includes(s.needle)).map((s) => `${s.id}: ${s.at}`);
    expect(missing).toEqual([]);
  });

  it('has a text for every shortcut, group and key word', () => {
    for (const s of SHORTCUTS) expect(tr(`shortcuts.item.${s.id}`), s.id).toBeTruthy();
    for (const g of GROUPS) expect(tr(`shortcuts.group.${g}`), g).toBeTruthy();
    expect(comboText(tr, ['Ctrl', 'Shift', 'Z'])).toBe('Ctrl+Shift+Z');
  });

  it('lists the keys of the windows in their own group', () => {
    const ids = new Set(SHORTCUTS.filter((s) => s.group === 'windows').map((s) => s.id));
    for (const id of ['windowSwitch', 'windowClose', 'windowEsc', 'windowMaximise', 'windowSnap']) expect(ids.has(id), id).toBe(true);
    expect(shortcutsMarkdown(tr)).toContain(`## ${tr('shortcuts.group.windows')}`);
  });

  it('builds the help page in groups', () => {
    const md = shortcutsMarkdown(tr);
    expect(md.startsWith('# Keyboard shortcuts')).toBe(true);
    expect(md).toContain('## Everywhere');
    expect(md).toContain('`Ctrl+Enter`');
    expect(withKeys(tr, 'Play', 'play')).toBe('Play (Ctrl+Enter)');
  });
});

describe('the app-wide keys', () => {
  it('Ctrl+1…9 opens a screen of the column, Alt+Home the Hub, also on a keyboard whose digits need Shift', () => {
    expect(globalAction(key('3', { ctrlKey: true, code: 'Digit3' }), 'none')).toEqual({ kind: 'module', n: 3 });
    expect(globalAction(key('"', { ctrlKey: true, code: 'Digit3' }), 'none')).toEqual({ kind: 'module', n: 3 });
    expect(globalAction(key('Home', { altKey: true, code: 'Home' }), 'text')).toEqual({ kind: 'hub' });
    expect(globalAction(key('0', { ctrlKey: true, code: 'Digit0' }), 'none')).toBeNull();
    expect(globalAction(key('L', { ctrlKey: true, shiftKey: true, code: 'KeyL' }), 'none')).toEqual({ kind: 'layout' });
    expect(globalAction(key('L', { ctrlKey: true, shiftKey: true, code: 'KeyL' }), 'editor')).toBeNull();
    expect(globalAction(key('3', { code: 'Digit3' }), 'none')).toBeNull();
    expect(globalAction(key('3', { ctrlKey: true, altKey: true, code: 'Digit3' }), 'none')).toBeNull();
  });

  it('Ctrl+Enter plays and "/" goes to the search box, never while typing', () => {
    expect(globalAction(key('Enter', { ctrlKey: true }), 'none')).toEqual({ kind: 'play' });
    expect(globalAction(key('Enter', { ctrlKey: true }), 'text')).toBeNull();
    expect(globalAction(key('/'), 'none')).toEqual({ kind: 'search' });
    expect(globalAction(key('/', { shiftKey: true }), 'control')).toEqual({ kind: 'search' });
    expect(globalAction(key('/'), 'text')).toBeNull();
  });

  it('a code editor keeps every key', () => {
    for (const k of [key('1', { ctrlKey: true, code: 'Digit1' }), key('0', { ctrlKey: true }), key('Enter', { ctrlKey: true }), key('/')]) expect(globalAction(k, 'editor')).toBeNull();
  });

  it('tells where focus is', () => {
    expect(focusKind(null)).toBe('none');
    expect(focusKind(at('.monaco-editor'))).toBe('editor');
    expect(focusKind(at('textarea'))).toBe('text');
    expect(focusKind(at('button'))).toBe('control');
    expect(focusKind(at(null))).toBe('none');
  });

  it('Space switches the selected mod only when nothing focused takes Space', () => {
    expect(isToggleKey(key(' '), 'none')).toBe(true);
    expect(isToggleKey(key(' '), 'control')).toBe(false);
    expect(isToggleKey(key(' '), 'text')).toBe(false);
    expect(isToggleKey(key(' ', { ctrlKey: true }), 'none')).toBe(false);
  });
});
