/**
 * The welcome tour over the real app: a few steps, each pointing at a part of the screen through
 * the help spotlight (`data-help` markers). Opens by itself once on a new install; a PC that saw
 * the old welcome is offered it once; Help opens it any time.
 */
export interface TourStep {
  key: 'welcome' | 'profile' | 'play' | 'health' | 'modules' | 'look' | 'firstSteps' | 'ready';
  /** The `data-help` marker lit up; the window sits clear of it. */
  target: string;
}

export const TOUR_STEPS: TourStep[] = [
  { key: 'welcome', target: 'hub.screen' },
  { key: 'profile', target: 'shell.profile' },
  { key: 'play', target: 'shell.play' },
  { key: 'health', target: 'shell.diagnostics' },
  { key: 'modules', target: 'shell.modules' },
  { key: 'look', target: 'settings.look.theme' },
];

/** The look step opens Settings > Appearance; every other step is over the Hub. */
export const LOOK_STEP_PLACE = { screen: 'SETTINGS', sub: 'LOOK' } as const;

/** The steps: the last one invites to "First steps" when the Hub shows that card, else points at help. */
export const tourSteps = (firstStepsShown: boolean): TourStep[] => [
  ...TOUR_STEPS,
  firstStepsShown ? { key: 'firstSteps', target: 'hub.firstSteps' } : { key: 'ready', target: 'shell.wiki' },
];

export const tourBodyKey = (key: TourStep['key']): string => (key === 'modules' || key === 'ready' ? 'bodyWiki' : 'body');

/** The old welcome's key: set, that PC already went through a welcome. */
export const WELCOME_DONE_KEY = 'pz_welcome_done';
/** Set once this tour was finished or skipped. */
export const TOUR_DONE_KEY = 'pz_tour_done';
/** Set once the offer of the new tour was answered. */
export const TOUR_OFFER_KEY = 'pz_tour_offer_done';
/** Anything can open the tour by sending this event on window. */
export const SHOW_WELCOME_EVENT = 'pzms-show-welcome';

export type TourStart = 'open' | 'offer' | 'none';

/** What the app does at start: open the tour (new install), offer it once (saw the old one), or nothing. */
export const tourStart = (get: (key: string) => string | null): TourStart => {
  if (get(TOUR_DONE_KEY) === '1') return 'none';
  if (get(WELCOME_DONE_KEY) === '1') return get(TOUR_OFFER_KEY) === '1' ? 'none' : 'offer';
  return 'open';
};

const store = (): Storage | null => (typeof localStorage === 'undefined' ? null : localStorage);

export const readTourStart = (s: Storage | null = store()): TourStart => {
  try {
    return s ? tourStart((k) => s.getItem(k)) : 'none';
  } catch {
    return 'none';
  }
};

const mark = (keys: string[], s: Storage | null) => {
  try {
    for (const k of keys) s?.setItem(k, '1');
  } catch {
    // asked again next start: no harm
  }
};

/** Finished or skipped: it never opens by itself again, nor is it offered. */
export const markTourDone = (s: Storage | null = store()) => mark([TOUR_DONE_KEY, WELCOME_DONE_KEY, TOUR_OFFER_KEY], s);
/** "No, thanks" to the offer. */
export const dismissTourOffer = (s: Storage | null = store()) => mark([TOUR_OFFER_KEY], s);

export const openTour = () => window.dispatchEvent(new Event(SHOW_WELCOME_EVENT));

export interface Rect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/**
 * Where the window goes: centred, moved below or above a target it would cover, so it never hides
 * what it talks about (a target too big for either stays under the centred window). Returns its top.
 */
export const windowTop = (target: Rect | null, win: { w: number; h: number }, view: { w: number; h: number }, gap = 24): number => {
  const top = Math.max(12, (view.h - win.h) / 2);
  if (!target) return top;
  const left = (view.w - win.w) / 2;
  const covers = target.left < left + win.w && target.right > left && target.top < top + win.h && target.bottom > top;
  if (!covers) return top;
  const below = target.bottom + gap;
  if (below + win.h <= view.h - 12) return below;
  const above = target.top - gap - win.h;
  return above >= 12 ? above : top;
};
