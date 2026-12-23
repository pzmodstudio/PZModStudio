import { describe, expect, it } from 'vitest';
import { HELP_ONLY_ZONES, helpOnlyZone, opensMenu, resolveHelp } from './menuHelp';

const SRC = import.meta.glob('./ContextMenu.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const menu = Object.values(SRC)[0];

const inside = (...selectors: string[]) => ({ closest: (sel: string) => (sel.split(',').map((s) => s.trim()).some((s) => selectors.includes(s)) ? {} : null) });
const nowhere = { closest: () => null };

describe('the help-only menu for free text', () => {
  it('opens in the help panel, in Settings by marker and in Settings by screen', () => {
    expect(helpOnlyZone(inside('[data-help-panel]'))).toBe(true);
    expect(helpOnlyZone(inside('[data-help^="settings."]'))).toBe(true);
    expect(helpOnlyZone(inside('[data-look-tab="SETTINGS"]'))).toBe(true);
  });
  it('keeps blank areas elsewhere as they were', () => {
    expect(helpOnlyZone(nowhere)).toBe(false);
    expect(helpOnlyZone(null)).toBe(false);
    expect(helpOnlyZone(undefined)).toBe(false);
  });
  it('names its three zones', () => {
    expect(HELP_ONLY_ZONES.split(',').map((s) => s.trim())).toEqual(['[data-help-panel]', '[data-help^="settings."]', '[data-look-tab="SETTINGS"]']);
  });
  it('opens a menu with no items only when asked to by the flag', () => {
    expect(opensMenu(0, false)).toBe(false);
    expect(opensMenu(0, true)).toBe(true);
    expect(opensMenu(3, false)).toBe(true);
  });
  it('is wired into the provider: the zone sets the flag and the flag lets an empty menu open', () => {
    expect(menu).toContain('helpOnlyZone(e.target');
    expect(menu).toContain('helpOnlyMarks.add(e)');
    expect(menu).toMatch(/const helpOnly = !!native && helpOnlyMarks\.has\(native\)/);
    expect(menu).toContain('opensMenu(items.length, helpOnly)');
  });
  it('its Help from inside the wiki goes to the screen page, with nothing noted as missing', () => {
    const a = resolveHelp({ keys: [], inHelp: true }, { hub: '# Hub' }, 'hub');
    expect(a).toEqual({ page: 'hub', missing: [], by: 'screen' });
  });
});
