import type { TFunction } from 'i18next';
import { ArrowLeft, ArrowRight, Copy, Minus, Paintbrush, Square, Trash2, X } from 'lucide-react';
import type { MenuItem } from './ContextMenu';

/** "Minimise (Ctrl+↓)" -> "Minimise": the ring has no room for the key; the full text stays on hover. */
export const shortLabel = (text: string) => text.replace(/\s*(\([^)]*\)|（[^）]*）)\s*$/, '') || text;

/** Right-click on a window's title bar: the same as its buttons. */
export const titleBarMenu = (
  t: TFunction,
  o: { maxed: boolean; canBack: boolean; onBack: () => void; onMinimise: () => void; onToggleMax: () => void; onClose: () => void },
): MenuItem[] => {
  const max = o.maxed ? t('windows.restore') : t('windows.maximise');
  return [
    { label: shortLabel(max), title: max, icon: o.maxed ? Copy : Square, tone: 'look', slot: 'N', onSelect: o.onToggleMax },
    { label: shortLabel(t('windows.minimise')), title: t('windows.minimise'), icon: Minus, tone: 'look', slot: 'S', onSelect: o.onMinimise },
    ...(o.canBack ? [{ label: t('windows.back'), icon: ArrowLeft, tone: 'go' as const, slot: 'W' as const, onSelect: o.onBack }] : []),
    { label: shortLabel(t('windows.close')), title: t('windows.close'), icon: X, slot: 'SE', separatorBefore: true, onSelect: o.onClose },
  ];
};

/**
 * Right-click on the empty part of a window: its look first (on N, where Maximise moves off), then
 * what its title bar offers, and pinning it when it can be pinned.
 */
export const windowBodyMenu = (
  t: TFunction,
  o: Parameters<typeof titleBarMenu>[1] & { onLook?: () => void; pin?: MenuItem | null },
): MenuItem[] => {
  const look: MenuItem[] = o.onLook ? [{ label: t('nav.custom.look'), title: t('windows.look.button'), icon: Paintbrush, slot: 'N', comesBack: true, lookScope: 'window', onSelect: o.onLook }] : [];
  const bar = titleBarMenu(t, o).map((i) => (look.length > 0 && i.slot === 'N' ? { ...i, slot: undefined } : i));
  return [...look, ...bar, ...(o.pin ? [{ ...o.pin, separatorBefore: true }] : [])];
};

/** Right-click on a Hub card: what its ⋯ menu offers that is one click. */
export const hubCardMenu = (t: TFunction, o: { card?: string; onLook: () => void; onStep: (dir: -1 | 1) => void; onRemove: () => void }): MenuItem[] => [
  { label: o.card ? t('hub.menu.lookOf', { card: o.card }) : t('hub.menu.look'), title: t('hub.menu.lookHint'), icon: Paintbrush, slot: 'N', comesBack: true, lookScope: 'card', onSelect: o.onLook },
  { label: shortArrow(t('hub.menu.earlier')), icon: ArrowLeft, slot: 'W', onSelect: () => o.onStep(-1) },
  { label: shortArrow(t('hub.menu.later')), icon: ArrowRight, slot: 'E', onSelect: () => o.onStep(1) },
  { label: t('hub.menu.remove'), icon: Trash2, danger: true, slot: 'SE', separatorBefore: true, onSelect: o.onRemove },
];

/** "← Earlier" -> "Earlier": the ring's direction already says where. */
const shortArrow = (text: string) => text.replace(/^[←→]\s*|\s*[←→]$/g, '') || text;
