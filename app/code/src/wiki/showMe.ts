import type { ActiveTab } from '../types';
import { helpPlace } from '../components/common/helpPlaces';
import { findGoTo, goTo } from '../components/common/goTo';
import { openModKinds } from '../components/common/ModKindsDialog';
import { openFolderMap } from '../components/common/FolderMapDialog';
import { openQuickSearch } from '../services/quickSearch';
import { SHOW_WELCOME_EVENT } from '../components/onboarding/tour';
import { learnShown } from './wikiLearn';
import { WIKI_SHOWN_EVENT } from './wikiEvents';

export const SCREENS: ActiveTab[] = ['HOME', 'MOD_LIST', 'HEALTH', 'BROWSE', 'DOWNLOADS', 'SERVERS', 'PROFILES', 'SAVES', 'WHATS_NEW', 'MAPS', 'MERGER', 'MONITOR', 'DEVELOPER', 'SETTINGS'];

const OPENS: Record<string, () => void> = {
  modKinds: openModKinds,
  folderMap: openFolderMap,
  search: () => openQuickSearch(),
  tour: () => window.dispatchEvent(new Event(SHOW_WELCOME_EVENT)),
};

export type ShowMe =
  | { kind: 'dev'; tab: string }
  | { kind: 'module'; screen: ActiveTab }
  | { kind: 'spot' | 'menu' | 'demo'; id: string }
  | { kind: 'open'; what: string };

export const parseShowMe = (s: string): ShowMe | null => {
  const at = s.indexOf('.');
  const kind = s.slice(0, at);
  const arg = s.slice(at + 1);
  if (at < 1 || !arg) return null;
  if (kind === 'dev' && ['check', 'new', 'publish', 'api', 'maps', 'mp', 'reload', 'drafts'].includes(arg)) return { kind, tab: arg };
  if (kind === 'module') return SCREENS.includes(arg as ActiveTab) ? { kind, screen: arg as ActiveTab } : null;
  if (kind === 'open') return OPENS[arg] ? { kind, what: arg } : null;
  if (kind === 'spot' || kind === 'menu' || kind === 'demo') return { kind, id: arg };
  return null;
};

const later = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

const bringSpot = (id: string): Promise<HTMLElement | null> => {
  const place = findGoTo(id) ? null : helpPlace(id);
  return goTo({ screen: place?.screen, sub: place?.sub, target: id });
};

const openMenuOn = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
};

export const runShowMe = async (raw: string, page?: string) => {
  const a = parseShowMe(raw);
  if (!a) return;
  learnShown(raw);
  if (a.kind === 'dev') {
    const tab = await goTo({ screen: 'DEVELOPER', target: `devtab.${a.tab}` });
    if (tab instanceof HTMLButtonElement && !tab.disabled) tab.click();
  } else if (a.kind === 'module') void goTo({ screen: a.screen });
  else if (a.kind === 'open') OPENS[a.what]();
  else {
    const el = await bringSpot(a.id);
    if (a.kind === 'menu' && el) {
      await later(500);
      openMenuOn(el);
    }
  }
  window.dispatchEvent(new CustomEvent<string | undefined>(WIKI_SHOWN_EVENT, { detail: page }));
};
