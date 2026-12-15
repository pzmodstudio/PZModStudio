import { Plus } from 'lucide-react';
import type { MenuItem } from '../common/ContextMenu';
import { BoardLayout, addableCards } from './hubLayout';
import type { HubLevel } from './hubWidgets';

export const hubAddMenu = (board: BoardLayout, level: HubLevel, label: string, onOpen: () => void): MenuItem[] =>
  addableCards(board, level).length ? [{ label, icon: Plus, onSelect: onOpen }] : [];
