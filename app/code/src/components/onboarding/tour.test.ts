import { describe, expect, it } from 'vitest';
import { helpPlace } from '../common/helpPlaces';
import { LOOK_STEP_PLACE, TOUR_DONE_KEY, TOUR_OFFER_KEY, WELCOME_DONE_KEY, dismissTourOffer, markTourDone, tourStart, tourSteps, windowTop } from './tour';

const CODE = import.meta.glob('../../**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

const memory = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m } as unknown as Storage & { m: Map<string, string> };
};
const startOf = (s: Storage) => tourStart((k) => s.getItem(k));

describe('the welcome tour steps', () => {
  it('has 4 to 7 steps and ends on First steps when the Hub shows it', () => {
    const with_ = tourSteps(true);
    expect(with_.length).toBeGreaterThanOrEqual(4);
    expect(with_.length).toBeLessThanOrEqual(7);
    expect(with_[with_.length - 1]).toEqual({ key: 'firstSteps', target: 'hub.firstSteps' });
    expect(with_[0].key).toBe('welcome');
  });

  it('ends on the help button when there is no First steps card', () => {
    const steps = tourSteps(false);
    expect(steps[steps.length - 1]).toEqual({ key: 'ready', target: 'shell.help' });
    expect(steps.some((s) => s.key === 'firstSteps')).toBe(false);
  });

  it('invites to try the look just before the last step, in Settings > Appearance', () => {
    for (const steps of [tourSteps(true), tourSteps(false)]) {
      expect(steps[steps.length - 2]).toEqual({ key: 'look', target: 'settings.look.theme' });
      expect(helpPlace('settings.look.theme')).toMatchObject(LOOK_STEP_PLACE);
    }
  });

  it('every step points at a data-help marker in the code', () => {
    const all = Object.values(CODE).join('\n');
    for (const s of [...tourSteps(true), ...tourSteps(false)]) expect(all, s.target).toContain(`data-help="${s.target}"`);
  });
});

describe('when the tour shows', () => {
  it('opens by itself on a new install', () => {
    expect(startOf(memory())).toBe('open');
  });

  it('is offered once to a PC that went through the old welcome, never forced', () => {
    const s = memory({ [WELCOME_DONE_KEY]: '1' });
    expect(startOf(s)).toBe('offer');
    dismissTourOffer(s);
    expect(startOf(s)).toBe('none');
  });

  it('never again once finished or skipped', () => {
    const s = memory();
    markTourDone(s);
    expect(startOf(s)).toBe('none');
    expect(s.getItem(TOUR_DONE_KEY)).toBe('1');
    expect(s.getItem(TOUR_OFFER_KEY)).toBe('1');
    expect(s.getItem(WELCOME_DONE_KEY)).toBe('1');
  });
});

describe('where the window sits', () => {
  const win = { w: 460, h: 220 };
  const view = { w: 1400, h: 900 };
  const centre = (900 - 220) / 2;

  it('centred without a target, or when the target is beside it', () => {
    expect(windowTop(null, win, view)).toBe(centre);
    expect(windowTop({ top: 56, bottom: 900, left: 0, right: 220 }, win, view)).toBe(centre);
  });

  it('below a target it would cover in the top half, above one in the bottom half', () => {
    expect(windowTop({ top: 300, bottom: 400, left: 600, right: 800 }, win, view)).toBe(424);
    expect(windowTop({ top: 520, bottom: 800, left: 600, right: 800 }, win, view)).toBe(520 - 24 - 220);
  });

  it('stays centred over a target too big to avoid', () => {
    expect(windowTop({ top: 60, bottom: 880, left: 240, right: 1380 }, win, view)).toBe(centre);
  });
});
