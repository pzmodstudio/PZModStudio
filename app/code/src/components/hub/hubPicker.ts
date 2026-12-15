import { CardSize, HubLevel, widgetDef } from './hubWidgets';
import { BoardLayout, addableCards, boardOf, placedCards, setCardSize, showCard } from './hubLayout';
import { cardLocked } from './hubData';

export interface PickerCard {
  id: string;
  size: CardSize;
  locked: boolean;
}

export interface Ghost {
  id: string;
  size: CardSize;
}

export const pickerCards = (b: BoardLayout, level: HubLevel, hasProfile: boolean): PickerCard[] =>
  addableCards(b, level).map((id) => {
    const def = widgetDef(id)!;
    return { id, size: b.sizes[id] ?? def.size[boardOf(level)], locked: cardLocked(def.needsProfile, hasProfile) };
  });

export const ghostOf = (b: BoardLayout, level: HubLevel, id: string, hasProfile: boolean): Ghost | null => {
  const card = pickerCards(b, level, hasProfile).find((c) => c.id === id);
  return card ? { id: card.id, size: card.size } : null;
};

export const placeCard = (b: BoardLayout, level: HubLevel, ghost: Ghost): BoardLayout => setCardSize(showCard(b, level, ghost.id, true), ghost.id, ghost.size);

export const landingIndex = (b: BoardLayout, level: HubLevel, ghost: Ghost): number => placedCards(placeCard(b, level, ghost), level).findIndex((c) => c.id === ghost.id);
