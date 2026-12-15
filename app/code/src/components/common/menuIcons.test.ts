import { describe, expect, it } from 'vitest';
import { Copy } from 'lucide-react';
import type { MenuItem } from './ContextMenu';
import { GROUP_ICON, TONE_ICON, withIcons } from './menuIcons';
import { MENU_TONES, toneOf, toneOfIcon } from './menuTone';

const noop = () => undefined;

describe('menu icons', () => {
  it('gives every tone an icon that says the same tone', () => {
    for (const tone of MENU_TONES) {
      expect(TONE_ICON[tone]).toBeTruthy();
      if (tone !== 'neutral') expect(toneOfIcon(TONE_ICON[tone])).toBe(tone);
    }
  });

  it('keeps an item own icon and fills the missing ones', () => {
    const out = withIcons<MenuItem>([
      { label: 'copy', icon: Copy, onSelect: noop },
      { label: 'remove', danger: true, onSelect: noop },
      { label: 'plain', onSelect: noop },
      { label: 'group', onSelect: noop, children: [{ label: 'look', tone: 'look' as const, onSelect: noop }] },
    ]);
    expect(out[0].icon).toBe(Copy);
    expect(out[1].icon).toBe(TONE_ICON.danger);
    expect(out[2].icon).toBe(TONE_ICON.neutral);
    expect(out[3].icon).toBe(GROUP_ICON);
    expect(out[3].children?.[0].icon).toBe(TONE_ICON.look);
  });

  it('never changes an item tone by the icon it adds', () => {
    const items = [{ label: 'a', tone: 'go' as const, onSelect: noop }, { label: 'b', danger: true, onSelect: noop }, { label: 'c', onSelect: noop }];
    withIcons(items).forEach((item, n) => expect(toneOf(item)).toBe(toneOf(items[n])));
  });

  it('a disabled item still gets the icon of what it would do', () => {
    expect(withIcons<MenuItem>([{ label: 'x', danger: true, disabled: true, onSelect: noop }])[0].icon).toBe(TONE_ICON.danger);
  });
});
