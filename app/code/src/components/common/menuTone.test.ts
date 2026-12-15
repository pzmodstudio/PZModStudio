import { describe, expect, it } from 'vitest';
import { BookOpen, Check, Copy, EyeOff, Paintbrush, Pin, Star, Trash2 } from 'lucide-react';
import { toneOf } from './menuTone';
import { buildModItemMenu } from '../../utils/modItemMenu';
import { hubCardMenu, titleBarMenu } from './frameMenus';

const t = ((k: string) => k) as never;

describe('a menu item says what it does in colour', () => {
  it('reads the icon when nothing else is said', () => {
    expect(toneOf({ icon: Trash2 })).toBe('danger');
    expect(toneOf({ icon: Check })).toBe('good');
    expect(toneOf({ icon: BookOpen })).toBe('go');
    expect(toneOf({ icon: Paintbrush })).toBe('look');
    expect(toneOf({ icon: Star })).toBe('fav');
    expect(toneOf({ icon: Pin })).toBe('fav');
    expect(toneOf({ icon: Copy })).toBe('neutral');
    expect(toneOf({})).toBe('neutral');
  });
  it('its own tone first, then danger, then the icon', () => {
    expect(toneOf({ icon: EyeOff })).toBe('look');
    expect(toneOf({ icon: EyeOff, tone: 'good' })).toBe('good');
    expect(toneOf({ icon: Check, danger: true })).toBe('danger');
    expect(toneOf({ icon: Copy, danger: true, tone: 'go' })).toBe('go');
  });
  it('an unavailable item stays grey', () => {
    expect(toneOf({ icon: Trash2, disabled: true })).toBe('neutral');
    expect(toneOf({ tone: 'good', disabled: true })).toBe('neutral');
  });
  it('the main menus come out coloured', () => {
    const mod = buildModItemMenu(t, { installed: true, on: true, workshopId: '1', name: 'X' } as never, { toggle: () => undefined, openWorkshop: () => undefined, openFolder: () => undefined, favorite: { on: false, toggle: () => undefined } });
    const tones = Object.fromEntries(mod.map((i) => [i.label, toneOf(i)]));
    expect(tones['modList.menu.switchOff']).toBe('good');
    expect(tones['modList.menu.openBrowser']).toBe('go');
    expect(tones['modList.menu.openFolder']).toBe('go');
    expect(tones['dialogs.keep.favorite']).toBe('fav');
    const hub = hubCardMenu(t, { onLook: () => undefined, onStep: () => undefined, onRemove: () => undefined });
    expect(hub.map(toneOf)).toEqual(['look', 'neutral', 'neutral', 'danger']);
    const win = titleBarMenu(t, { maxed: false, canBack: true, onBack: () => undefined, onMinimise: () => undefined, onToggleMax: () => undefined, onClose: () => undefined });
    expect(win.map(toneOf)).toEqual(['look', 'look', 'go', 'neutral']);
  });
});
