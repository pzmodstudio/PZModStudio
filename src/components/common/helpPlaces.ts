import { useEffect, useRef } from 'react';
import type { ActiveTab } from '../../types';

/**
 * Where a help reference's target lives when it is not on screen, and how to bring it there.
 * Matched by the longest id prefix; ids come from `data-help` markers in the code.
 */
export interface HelpPlace {
  screen?: ActiveTab;
  screenLabel?: string;
  /** A tab of that screen, opened through useHelpReveal. */
  sub?: string;
  subLabel?: string;
  /** Shown only in the Complete view. */
  complete?: boolean;
  /** A fixed note instead (a key under help.spot). */
  note?: 'gameRunning';
}

const SETTINGS = { screen: 'SETTINGS', screenLabel: 'nav.settings' } as const;
const LIST = { screen: 'MOD_LIST', screenLabel: 'nav.modList' } as const;
const DIAG = { screen: 'HEALTH', screenLabel: 'nav.health' } as const;
const diagTab = (sub: string, complete = false): HelpPlace => ({ ...DIAG, sub, subLabel: `health.tabs.${sub}`, complete });

const PLACES: Record<string, HelpPlace> = {
  'settings.': SETTINGS,
  'settings.tab.paths': { ...SETTINGS, sub: 'PATHS', subLabel: 'settings.tabPaths' },
  'settings.tab.alerts': { ...SETTINGS, sub: 'ALERTS', subLabel: 'settings.tabAlerts' },
  'settings.tab.app': { ...SETTINGS, sub: 'APP', subLabel: 'settings.tabApp' },
  'settings.tab.look': { ...SETTINGS, sub: 'LOOK', subLabel: 'settings.tabLook' },
  'settings.tab.advanced': { ...SETTINGS, sub: 'ADVANCED', subLabel: 'settings.tabAdvanced', complete: true },
  'settings.tab.shim': { ...SETTINGS, sub: 'POLYFILLS', subLabel: 'settings.tabShim', complete: true },
  'settings.tab.mcp': { ...SETTINGS, sub: 'MCP', subLabel: 'settings.tabMcp', complete: true },
  'settings.paths.': { ...SETTINGS, sub: 'PATHS', subLabel: 'settings.tabPaths' },
  'settings.alerts.': { ...SETTINGS, sub: 'ALERTS', subLabel: 'settings.tabAlerts' },
  'settings.app.': { ...SETTINGS, sub: 'APP', subLabel: 'settings.tabApp' },
  'settings.look.': { ...SETTINGS, sub: 'LOOK', subLabel: 'settings.tabLook' },
  'settings.advanced.': { ...SETTINGS, sub: 'ADVANCED', subLabel: 'settings.tabAdvanced', complete: true },
  'modlist.': LIST,
  'health.': DIAG,
  'health.part.game': { ...DIAG, complete: true },
  'health.part.server': { ...DIAG, complete: true },
  'health.tab.problems': diagTab('problems'),
  'health.fixAll': diagTab('problems'),
  'health.tab.conflicts': diagTab('conflicts', true),
  'health.tab.security': diagTab('security', true),
  'health.tab.audit': diagTab('audit', true),
  'health.tab.modtime': diagTab('modtime', true),
  'health.tab.live': diagTab('live', true),
  'health.tab.memory': diagTab('memory', true),
  'health.tab.boot': diagTab('boot', true),
  'health.tab.frames': diagTab('frames', true),
  'health.tab.disk': diagTab('disk', true),
  'shell.live': { note: 'gameRunning' },
};

export const helpPlace = (id: string): HelpPlace => {
  const key = Object.keys(PLACES)
    .filter((k) => id === k || (k.endsWith('.') && id.startsWith(k)))
    .sort((a, b) => b.length - a.length)[0];
  return key ? PLACES[key] : {};
};

/** What the reference says when its target is not on screen, and what a click may open. */
export const missingHint = (
  place: HelpPlace,
  screen: ActiveTab | null,
  simple: boolean
): { key: string; label?: string; reveal?: { screen?: ActiveTab; sub?: string } } => {
  if (place.complete && simple) return { key: 'help.spot.complete' };
  if (place.note) return { key: `help.spot.${place.note}` };
  if (place.screen && screen && place.screen !== screen)
    return { key: 'help.spot.onScreen', label: place.screenLabel, reveal: { screen: place.screen, sub: place.sub } };
  if (place.sub) return { key: 'help.spot.inTab', label: place.subLabel, reveal: { screen: place.screen, sub: place.sub } };
  return { key: 'help.spot.notNow' };
};

export const HELP_REVEAL_EVENT = 'pzms-help-reveal';
type Reveal = { screen?: ActiveTab; sub?: string };
let pending: Reveal | null = null;

/** Asks the app to show a screen and/or one of its tabs. */
export const revealHelp = (r: Reveal) => {
  pending = r;
  window.dispatchEvent(new CustomEvent<Reveal>(HELP_REVEAL_EVENT, { detail: r }));
};

/** A screen opens the tab a help reference asks for, also when the screen mounts because of it. */
export const useHelpReveal = (screen: ActiveTab, open: (sub: string) => void) => {
  const cb = useRef(open);
  cb.current = open;
  useEffect(() => {
    const take = (r: Reveal | null) => {
      if (!r || r.screen !== screen || !r.sub) return;
      pending = null;
      cb.current(r.sub);
    };
    take(pending);
    const on = (e: Event) => take((e as CustomEvent<Reveal>).detail);
    window.addEventListener(HELP_REVEAL_EVENT, on);
    return () => window.removeEventListener(HELP_REVEAL_EVENT, on);
  }, [screen]);
};
