import { describe, expect, it } from 'vitest';
// @ts-expect-error node's fs, in a test that runs on node (the app itself has no @types/node)
import { readFileSync } from 'node:fs';
import { DEV_KEY, DEV_NOTE_KEY, applyModeAttributes, devActive, devNoteDue, devSwitchShown, markDevNoteSeen, readDevChoice } from './devMode';

const store = (entries: Record<string, string> = {}) => {
  const map = new Map(Object.entries(entries));
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), map };
};

/** The few calls applyModeAttributes makes on the root, over a map. */
const fakeRoot = () => {
  const attrs = new Map<string, string>();
  return {
    attrs,
    el: {
      setAttribute: (k: string, v: string) => void attrs.set(k, v),
      removeAttribute: (k: string) => void attrs.delete(k),
    } as unknown as HTMLElement,
  };
};

const src = (rel: string): string => (readFileSync as (p: URL, enc: 'utf8') => string)(new URL(`../${rel}`, import.meta.url), 'utf8');

describe('Dev, the sub-switch of Complete', () => {
  it('is shown only in Complete', () => {
    expect(devSwitchShown('advanced')).toBe(true);
    expect(devSwitchShown('simple')).toBe(false);
  });

  it('is off in Simple, and the choice comes back in Complete', () => {
    const s = store({ [DEV_KEY]: 'true' });
    const choice = readDevChoice(s);
    expect(choice).toBe(true);
    expect(devActive('simple', choice)).toBe(false);
    expect(devActive('advanced', choice)).toBe(true);
    expect(devActive('advanced', readDevChoice(store()))).toBe(false);
  });

  it('keeps the key Settings used, so a player who had it on keeps it', () => {
    expect(DEV_KEY).toBe('pz_show_advanced');
  });

  it('says "Dev moved here" once, only in Complete', () => {
    const s = store();
    expect(devNoteDue('simple', s)).toBe(false);
    expect(devNoteDue('advanced', s)).toBe(true);
    markDevNoteSeen(s);
    expect(s.map.get(DEV_NOTE_KEY)).toBe('1');
    expect(devNoteDue('advanced', s)).toBe(false);
  });

  it('marks the page root for kits: data-mode simple|complete, data-dev only while Dev is on', () => {
    const r = fakeRoot();
    applyModeAttributes(r.el, 'advanced', true);
    expect(r.attrs.get('data-mode')).toBe('complete');
    expect(r.attrs.get('data-dev')).toBe('true');
    applyModeAttributes(r.el, 'simple', true);
    expect(r.attrs.get('data-mode')).toBe('simple');
    expect(r.attrs.has('data-dev')).toBe(false);
    applyModeAttributes(r.el, 'advanced', false);
    expect(r.attrs.has('data-dev')).toBe(false);
  });

  it('Settings no longer lists the developer option; the app root is marked at start', () => {
    const settings = src('components/settings/SettingsModule.tsx');
    expect(settings).not.toContain('settings.advanced.developer');
    expect(settings).not.toMatch(/setItem\('pz_show_advanced'/);
    expect(src('components/quick/quickEntries.ts')).not.toContain('settings.advanced.developer');
    expect(src('main.tsx')).toContain('watchModeAttributes(document.documentElement');
  });

  it('the column draws it as the mode-switch role, with Dev under Complete only', () => {
    const side = src('components/layout/StudioSidebar.tsx');
    expect(side).toContain('pz-mode-switch');
    expect(side).toMatch(/data-mode=\{mode === 'simple' \? 'simple' : 'complete'\}/);
    expect(side).toContain('data-mode="dev"');
    expect(side).toContain('aria-pressed={dev}');
    expect(side).toMatch(/\{devShown && \(/);
    expect(side).toContain('data-help="shell.dev"');
  });
});
