import type { ActiveTab } from '../types';
import type { UiMode } from './uiMode';
import { tabShown } from './uiMode';

/**
 * What opens when the Studio starts (Settings > App): the Hub, or one module of one profile
 * ("active": whichever is on then; else a profile's id, with its name for the message when gone).
 */
export type StartChoice = { kind: 'hub' } | { kind: 'module'; module: ActiveTab; profile: 'active' | string; profileName?: string };

export const START_KEY = 'pz_start_at';
/** The setting before 2026-12-08: SHOW_HUB / SHOW_STARTUP_SCREEN (Profiles) / OPEN_LAST_PROFILE (Mod List). */
export const OLD_START_KEY = 'pz_startup_behavior';
export const HUB: StartChoice = { kind: 'hub' };

/** Every module the choice offers (the Hub is the other choice), with its name's key. */
export const START_MODULES: [ActiveTab, string][] = [
  ['PROFILES', 'nav.profiles'], ['SAVES', 'nav.saves'], ['MONITOR', 'nav.monitor'], ['MOD_LIST', 'nav.modList'],
  ['WHATS_NEW', 'nav.whatsNew'], ['HEALTH', 'nav.health'], ['BROWSE', 'nav.browse'], ['DOWNLOADS', 'nav.downloads'],
  ['MAPS', 'nav.maps'], ['MERGER', 'nav.merger'], ['DEVELOPER', 'nav.developer'], ['SERVERS', 'nav.servers'],
];
export const moduleKey = (tab: ActiveTab): string => START_MODULES.find(([m]) => m === tab)?.[1] ?? 'nav.modList';

/** Shown in the modules column now: Simple's own screens; Developer only with the developer options. */
export const moduleShown = (tab: ActiveTab, mode: UiMode, developer: boolean): boolean =>
  tabShown(tab, mode) && (tab !== 'DEVELOPER' || developer);

/** The saved choice; an old setting becomes what it opened (Profiles or the Mod List, with the active profile). */
export const readStart = (raw: string | null | undefined, oldRaw?: string | null): StartChoice => {
  if (raw) {
    try {
      const v = JSON.parse(raw) as Partial<{ kind: string; module: ActiveTab; profile: string; profileName: string }>;
      if (v.kind === 'module' && START_MODULES.some(([m]) => m === v.module) && typeof v.profile === 'string' && v.profile) {
        return { kind: 'module', module: v.module as ActiveTab, profile: v.profile, ...(v.profileName ? { profileName: v.profileName } : {}) };
      }
    } catch {
      /* unreadable: the Hub */
    }
    return HUB;
  }
  if (oldRaw === 'SHOW_STARTUP_SCREEN') return { kind: 'module', module: 'PROFILES', profile: 'active' };
  if (oldRaw === 'OPEN_LAST_PROFILE') return { kind: 'module', module: 'MOD_LIST', profile: 'active' };
  return HUB;
};

export const saveStart = (choice: StartChoice, storage: Storage = localStorage) => {
  storage.setItem(START_KEY, JSON.stringify(choice));
  storage.removeItem(OLD_START_KEY);
};

export type StartReason = 'noActive' | 'gameRunning' | 'profileGone' | 'hidden' | 'launchFile' | 'failed';
/** Open `tab`; first switch `activate` on; or the Hub, saying why. */
export type StartStep = { tab: ActiveTab; activate?: string } | { tab: 'HOME'; reason: StartReason };

export interface StartContext {
  mode: UiMode;
  developer: boolean;
  activeId: string | null;
  profileIds: string[];
  gameRunning: boolean;
}

export const startStep = (choice: StartChoice, c: StartContext): StartStep => {
  if (choice.kind === 'hub') return { tab: 'HOME' };
  if (!moduleShown(choice.module, c.mode, c.developer)) return { tab: 'HOME', reason: 'hidden' };
  if (choice.profile === 'active') return c.activeId ? { tab: choice.module } : { tab: 'HOME', reason: 'noActive' };
  if (choice.profile === c.activeId) return { tab: choice.module };
  if (!c.profileIds.includes(choice.profile)) return { tab: 'HOME', reason: 'profileGone' };
  if (c.gameRunning) return { tab: 'HOME', reason: 'gameRunning' };
  return { tab: choice.module, activate: choice.profile };
};
