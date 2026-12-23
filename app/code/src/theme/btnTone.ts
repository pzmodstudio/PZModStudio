import { MENU_TONES, toneOfIcon, type MenuTone } from '../components/common/menuTone';

/**
 * A button's meaning, for a kit (`data-tone` on `.pz-btn`): the same six words as the menus
 * (danger removes or deletes, good switches on or adds or applies, go opens or is the main step,
 * look changes how something looks, fav is a favourite or a pin, neutral the rest). Studio CSS
 * draws nothing with it; Glass and Classic look the same.
 */
export type BtnTone = MenuTone;
export const BTN_TONES: readonly BtnTone[] = MENU_TONES;

const has = (cls: string, name: string) => new RegExp(`(^|\\s)${name}(?=\\s|$)`).test(cls);
/** A solid red button (not a hover or a faint tint): it removes something. */
const RED = /(^|\s)bg-((red|rose)-[5-9]00|bad-[5-9]00)(?=[\s/]|$)/;

/**
 * Its tone: the one given, then `danger`, then the danger variant (or a solid red), then what its
 * icon means, then the primary variant (the main step: go); neutral otherwise.
 */
export const btnTone = (b: { tone?: BtnTone; danger?: boolean; kind?: string; className?: string; icon?: unknown }): BtnTone => {
  if (b.tone) return b.tone;
  const cls = b.className ?? '';
  if (b.danger || has(cls, 'pz-btn-danger') || RED.test(cls)) return 'danger';
  const byIcon = b.icon ? toneOfIcon(b.icon) : undefined;
  if (byIcon) return byIcon;
  if (b.kind === 'primary' || has(cls, 'pz-btn-primary')) return 'go';
  return 'neutral';
};
