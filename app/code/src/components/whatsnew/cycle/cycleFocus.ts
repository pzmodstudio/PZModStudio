import { goTo } from '../../common/goTo';

export const CYCLE_FOCUS_EVENT = 'pzms-cycle-focus';

let wanted: string | null = null;

export const openCycle = (key: string) => {
  wanted = key;
  void goTo({ screen: 'HEALTH' });
  window.dispatchEvent(new CustomEvent(CYCLE_FOCUS_EVENT));
};

export const wantedCycle = (): string | null => wanted;

export const cycleShown = () => {
  wanted = null;
};
