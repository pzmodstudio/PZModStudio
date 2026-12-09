import { ActiveTab } from '../../types';

/** Screens with a "what is this screen" guide: its texts are under `guide.<page>`. */
export type GuidePage =
  | 'hub'
  | 'home'
  | 'profiles'
  | 'saves'
  | 'monitor'
  | 'modList'
  | 'whatsNew'
  | 'health'
  | 'browse'
  | 'downloads'
  | 'maps'
  | 'merger'
  | 'developer'
  | 'servers'
  | 'settings';

/** The guide the help column shows first for each screen (null: its help page alone). */
export const GUIDE_OF_TAB: Record<ActiveTab, GuidePage | null> = {
  HOME: 'hub',
  PROFILES: 'profiles',
  SAVES: 'saves',
  MONITOR: 'monitor',
  MOD_LIST: 'modList',
  WHATS_NEW: 'whatsNew',
  HEALTH: 'health',
  BROWSE: 'browse',
  DOWNLOADS: 'downloads',
  MAPS: 'maps',
  MERGER: 'merger',
  DEVELOPER: 'developer',
  SERVERS: 'servers',
  SETTINGS: 'settings',
};

const seenKey = (page: GuidePage) => `pz_guide_seen_${page}`;

/** Whether the player already opened this screen's guide (or folded the old on-page one). */
export function guideSeen(page: GuidePage): boolean {
  try {
    return localStorage.getItem(seenKey(page)) === '1' || localStorage.getItem(`pz_guide_folded_${page}`) === '1';
  } catch {
    return true;
  }
}

export function markGuideSeen(page: GuidePage): void {
  try {
    localStorage.setItem(seenKey(page), '1');
  } catch {
    // only a convenience
  }
}
