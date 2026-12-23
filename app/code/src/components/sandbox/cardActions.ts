const NOTHING_TO_DO = /^Nothing to do(:|\.| to play)/;

export type ShimOffer = { kind: 'live'; package: string } | { kind: 'draft'; package: string } | { kind: 'none' };

export const shimOffer = (packages: { display_name: string; is_packaged: boolean; is_active_in_modlist: boolean; is_companion_bridge: boolean }[]): ShimOffer => {
  const own = packages.filter((p) => !p.is_companion_bridge);
  const live = own.find((p) => p.is_packaged && p.is_active_in_modlist);
  if (live) return { kind: 'live', package: live.display_name };
  const draft = own.find((p) => !p.is_packaged);
  return draft ? { kind: 'draft', package: draft.display_name } : { kind: 'none' };
};

export const saysNothingToDo = (card: { recommended_action?: string | null }): boolean => NOTHING_TO_DO.test((card.recommended_action ?? '').trim());

export interface CardFacts {
  packageCard: boolean;
  file: string | null;
  modId: string | null;
  ownMod: boolean;
  knownFix: boolean;
  noiseOnly: boolean;
  javaCode: boolean;
}

export type CardButton = 'remove_copy' | 'fix_path';

export const cardButtons = (f: CardFacts): CardButton[] =>
  f.packageCard ? (f.file ? ['remove_copy'] : []) : !f.ownMod && f.modId && f.knownFix && !f.noiseOnly && !f.javaCode ? ['fix_path'] : [];
