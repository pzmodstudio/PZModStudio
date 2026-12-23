import i18next from 'i18next';
import type { ActiveTab } from '../../types';
import { helpPlace, revealHelp } from './helpPlaces';
import { flashTarget, motionIsReduced } from './goToFlash';
import { GoToEnv, GoToRequest, revealWith, runGoTo } from './goToCore';

export type { GoToRequest } from './goToCore';

const NOTICE = 'pzms-notice';

export const SCREEN_LABEL: Record<ActiveTab, string> = {
  HOME: 'simple.nav.home',
  MOD_LIST: 'nav.modList',
  HEALTH: 'nav.health',
  BROWSE: 'nav.browse',
  DOWNLOADS: 'nav.downloads',
  SERVERS: 'nav.servers',
  PROFILES: 'nav.profiles',
  SAVES: 'nav.saves',
  WHATS_NEW: 'nav.whatsNew',
  MAPS: 'nav.maps',
  MERGER: 'nav.merger',
  MONITOR: 'nav.monitor',
  DEVELOPER: 'nav.developer',
  SETTINGS: 'nav.settings',
};

const marked = (id: string) => {
  const v = CSS.escape(id);
  return Array.from(document.querySelectorAll<HTMLElement>(`[data-goto="${v}"], [data-help="${v}"]`)).filter((el) => !el.closest('[data-help-panel]'));
};

export const shownNow = (el: HTMLElement | null | undefined): el is HTMLElement => {
  if (!el || !el.isConnected) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};

export const findGoTo = (id: string): HTMLElement | null => marked(id).find(shownNow) ?? null;

export const placeOf = (req: GoToRequest): string => {
  if (req.place) return i18next.t(req.place);
  const p = typeof req.target === 'string' ? helpPlace(req.target) : {};
  const screen = p.screenLabel ?? (req.screen ? SCREEN_LABEL[req.screen] : undefined);
  return [screen, p.subLabel].filter(Boolean).map((k) => i18next.t(k!)).join(' › ');
};

export const sayNotFound = (req: GoToRequest) => {
  const place = placeOf(req);
  const text = place ? i18next.t('goTo.notFound', { place }) : i18next.t('goTo.notFoundHere');
  window.dispatchEvent(new CustomEvent<string>(NOTICE, { detail: text }));
};

type Mounter = { prefix: string; draw: (rest: string) => void };
const mounters: Mounter[] = [];

export const onGoToUndrawn = (prefix: string, draw: (rest: string) => void): (() => void) => {
  const entry = { prefix, draw };
  mounters.push(entry);
  return () => void mounters.splice(mounters.indexOf(entry), 1);
};

const domEnv: GoToEnv = {
  switchTo: (screen, sub) => revealHelp({ screen, sub }),
  find: findGoTo,
  findHidden: (id) => marked(id)[0] ?? null,
  mount: (id) => mounters.forEach((m) => id.startsWith(m.prefix) && m.draw(id.slice(m.prefix.length))),
  flash: (el) => void flashTarget(el),
  notFound: sayNotFound,
  reduced: motionIsReduced,
  wait: (ms) => new Promise((r) => window.setTimeout(r, ms)),
};

export const goTo = (req: GoToRequest): Promise<HTMLElement | null> => runGoTo(req, domEnv);

export const revealNow = (el: HTMLElement): HTMLElement => revealWith(el, domEnv);
