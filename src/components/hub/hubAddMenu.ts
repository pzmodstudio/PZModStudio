import { Plus } from 'lucide-react';
import type { MenuItem } from '../common/ContextMenu';
import { BoardLayout, addableCards, showCard } from './hubLayout';
import type { HubLevel } from './hubWidgets';

/**
 * The right-click on the Hub's background: one entry per card not on the board yet, in the order
 * the "Add a card" row shows them. Empty when every card is on (no menu opens then).
 */
export const hubAddMenu = (board: BoardLayout, level: HubLevel, nameOf: (id: string) => string, onBoard: (next: BoardLayout) => void): MenuItem[] =>
  addableCards(board, level).map((id) => ({ label: nameOf(id), icon: Plus, onSelect: () => onBoard(showCard(board, level, id, true)) }));
