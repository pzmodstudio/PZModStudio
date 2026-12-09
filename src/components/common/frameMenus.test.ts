import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import { titleBarMenu, windowBodyMenu } from './frameMenus';
import { layoutRadial } from './radialRules';
import { withScreenItems } from '../../services/screenMenu';

const t = ((k: string) => k) as unknown as TFunction;
const base = { maxed: false, canBack: false, onBack: () => undefined, onMinimise: () => undefined, onToggleMax: () => undefined, onClose: () => undefined };

describe("a window's background menu", () => {
  it('starts with Look… on N; Maximise moves to a free direction', () => {
    const items = windowBodyMenu(t, { ...base, onLook: () => undefined });
    expect(items[0].label).toBe('nav.custom.look');
    const ring = layoutRadial(items);
    expect(ring.slots.N?.label).toBe('nav.custom.look');
    expect(ring.slots.E?.label).toBe('windows.maximise');
    expect(ring.slots.S?.label).toBe('windows.minimise');
    expect(ring.more).toEqual([]);
  });
  it('without a look for its kind it is the title bar menu, plus pinning', () => {
    expect(windowBodyMenu(t, base).map((i) => i.label)).toEqual(titleBarMenu(t, base).map((i) => i.label));
    const pin = { label: 'pin', slot: 'W' as const, onSelect: () => undefined };
    const items = windowBodyMenu(t, { ...base, canBack: true, onLook: () => undefined, pin });
    expect(items[items.length - 1]).toMatchObject({ label: 'pin', separatorBefore: true });
    const ring = layoutRadial(items);
    expect(ring.slots.W?.label).toBe('windows.back');
    expect(Object.values(ring.slots).map((i) => i!.label)).toContain('pin');
  });
});

describe('screen background menus', () => {
  it("puts the screen's items first and a line before the rest", () => {
    const look = { label: 'look', onSelect: () => undefined };
    const card = { label: 'card', onSelect: () => undefined };
    expect(withScreenItems([look], [card])).toEqual([look, { ...card, separatorBefore: true }]);
    expect(withScreenItems([], [card])).toEqual([card]);
  });
});
