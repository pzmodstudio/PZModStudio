import type React from 'react';
import {
  AppWindow, BookOpen, Check, CheckCircle2, CircleMinus, CirclePlus, ExternalLink, Eye, EyeOff, FoldVertical, FolderOpen, FolderPlus, FolderX, Globe, HardDrive,
  ImageOff, ImagePlus, Info, Layers, ListOrdered, ListPlus, PackagePlus, Paintbrush, Palette, PanelBottom, PanelLeft, PanelRight, PanelTop, Pin, PinOff, Play, Power,
  PowerOff, Route, Search, Server, ShieldCheck, Star, StarOff, Stethoscope, Target, ToggleLeft, ToggleRight, Trash2, UnfoldVertical, UserCheck, UserMinus, UserPlus, XSquare,
} from 'lucide-react';

/**
 * What a menu item does, said as a colour (the list's icon chip, the ring's wedge on hover):
 * danger removes or deletes, good switches on/off or adds, go opens or goes somewhere, look changes
 * how something looks, fav is a favourite or a pin, neutral the rest. The colours themselves are
 * the theme's (menuFx.css `--tone-*`), so every look keeps its own.
 */
export type MenuTone = 'danger' | 'good' | 'go' | 'look' | 'fav' | 'neutral';

export const MENU_TONES: MenuTone[] = ['danger', 'good', 'go', 'look', 'fav', 'neutral'];

/** The meaning an icon carries in the app's menus; an icon used for two meanings is left out (neutral). */
const BY_ICON = new Map<unknown, MenuTone>([
  ...[Trash2, FolderX, ImageOff, CircleMinus, UserMinus, XSquare].map((i) => [i, 'danger'] as const),
  ...[Check, CheckCircle2, ToggleLeft, ToggleRight, Power, PowerOff, Play, UserCheck, UserPlus, CirclePlus, ListPlus, PackagePlus, FolderPlus, ShieldCheck].map((i) => [i, 'good'] as const),
  ...[AppWindow, ExternalLink, BookOpen, FolderOpen, Globe, Search, Stethoscope, Info, ListOrdered, Target, Route, Server, HardDrive, Layers, PanelRight].map((i) => [i, 'go'] as const),
  ...[Palette, Paintbrush, ImagePlus, Eye, EyeOff, PanelTop, PanelBottom, PanelLeft, FoldVertical, UnfoldVertical].map((i) => [i, 'look'] as const),
  ...[Star, StarOff, Pin, PinOff].map((i) => [i, 'fav'] as const),
]);

/** What an icon means in the menus (and on buttons: theme/btnTone.ts), or undefined. */
export const toneOfIcon = (icon: unknown): MenuTone | undefined => BY_ICON.get(icon);

interface Toned {
  tone?: MenuTone;
  danger?: boolean;
  icon?: React.ElementType;
  disabled?: boolean;
  children?: unknown[];
}

/**
 * An item's tone: its own `tone` first, then `danger`, then what its icon means. Unavailable
 * items stay grey (neutral) whatever they would do.
 */
export const toneOf = (item: Toned): MenuTone => {
  if (item.disabled) return 'neutral';
  if (item.tone) return item.tone;
  if (item.danger) return 'danger';
  return (item.icon && BY_ICON.get(item.icon)) || 'neutral';
};
