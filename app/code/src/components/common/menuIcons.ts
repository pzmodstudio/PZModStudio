import type React from 'react';
import { AppWindow, ChevronsRight, CircleDot, Palette, Power, Star, Trash2 } from 'lucide-react';
import { MenuTone, toneOf } from './menuTone';

export const TONE_ICON: Record<MenuTone, React.ElementType> = {
  danger: Trash2,
  good: Power,
  go: AppWindow,
  look: Palette,
  fav: Star,
  neutral: CircleDot,
};

export const GROUP_ICON: React.ElementType = ChevronsRight;

type Iconed = { icon?: React.ElementType; tone?: MenuTone; danger?: boolean; disabled?: boolean; children?: Iconed[] };

export const withIcons = <T extends Iconed>(items: T[]): T[] =>
  items.map((item) => {
    const children = item.children ? withIcons(item.children) : undefined;
    const icon = item.icon ?? (children ? GROUP_ICON : TONE_ICON[toneOf({ ...item, disabled: false })]);
    return { ...item, icon, ...(children ? { children } : {}) };
  });
