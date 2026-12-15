import i18next from 'i18next';
import { Copy, ExternalLink, Search } from 'lucide-react';
import type { MenuItem } from './ContextMenu';
import { linesAround, searchTextOfLine } from './menuSubject';

/**
 * The items of a log line, on top of "Copy line" (menuSubject's `line`): copy it with the lines
 * around it, search for its words (`onSearch`: the screen's own search box), open the card it
 * belongs to (`onOpen`), each only when the screen has it.
 */
export const lineMenuItems = (lines: readonly string[], at: number, onSearch?: (text: string) => void, onOpen?: () => void): MenuItem[] => {
  const out: MenuItem[] = [];
  if (lines.length > 1) out.push({ label: i18next.t('contextMenu.line.copyContext'), icon: Copy, onSelect: () => void navigator.clipboard?.writeText(linesAround(lines, at)).catch(() => undefined) });
  const words = searchTextOfLine(lines[at] ?? '');
  if (onSearch && words) out.push({ label: i18next.t('contextMenu.line.search'), title: words, icon: Search, onSelect: () => onSearch(words) });
  if (onOpen) out.push({ label: i18next.t('contextMenu.line.open'), icon: ExternalLink, tone: 'go', onSelect: onOpen });
  return out;
};
