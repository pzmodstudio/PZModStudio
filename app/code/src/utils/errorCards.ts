import { TranslatedErrorCard } from '../types';
import { errorShape } from './errorShape';

export function addErrorCard(prev: TranslatedErrorCard[], card: TranslatedErrorCard): TranslatedErrorCard[] {
  const shownAt = prev.findIndex((c) => c.id === card.id);
  if (shownAt >= 0) return prev.map((c, i) => (i === shownAt ? card : c));
  const shape = errorShape(card.raw_error);
  const isDuplicate = prev.some(
    (c) =>
      ((c.log ?? '') === (card.log ?? '') && c.title === card.title && errorShape(c.raw_error) === shape && (c.mod_name ?? '') === (card.mod_name ?? '')) ||
      ((c.log ?? '') === (card.log ?? '') && c.polyfill_rule_id_suggestion && c.polyfill_rule_id_suggestion === card.polyfill_rule_id_suggestion)
  );
  if (isDuplicate) return prev;
  return [card, ...prev];
}

export function addErrorCards(prev: TranslatedErrorCard[], cards: TranslatedErrorCard[]): TranslatedErrorCard[] {
  return cards.reduce(addErrorCard, prev);
}

export async function followErrorCards(
  listen: (onCard: (card: TranslatedErrorCard) => void) => Promise<() => void>,
  pull: () => Promise<TranslatedErrorCard[]>,
  show: (change: (prev: TranslatedErrorCard[]) => TranslatedErrorCard[]) => void,
  sessionStarts: () => number = () => 0
): Promise<() => void> {
  const unlisten = await listen((card) => show((prev) => addErrorCard(prev, card)));
  for (let tries = 0; tries < 2; tries += 1) {
    const startsBefore = sessionStarts();
    const sent = await pull().catch(() => []);
    if (sessionStarts() === startsBefore) {
      show((prev) => {
        const live = new Set(prev.map((card) => card.id));
        return addErrorCards(prev, sent.filter((card) => !live.has(card.id)));
      });
      break;
    }
  }
  return unlisten;
}
