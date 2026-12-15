import { Appearance, defaultAppearance } from '../../theme/appearance';

/** The Hub's "First steps": what is still missing to get the most out of the Studio, read from real state. */
export type FirstStepId = 'game' | 'zomboid' | 'steam' | 'profile' | 'look';

export interface FirstStepsState {
  gameDir: string;
  zomboidDir: string;
  pathsValid: boolean;
  /** null while it is being asked. */
  steam: boolean | null;
  profileName: string | null;
  profileCount: number;
  lookChosen: boolean;
}

export interface FirstStep {
  id: FirstStepId;
  done: boolean;
  /** Not known yet (Steam being asked): neither done nor a to-do. */
  pending?: boolean;
  optional?: boolean;
}

export const firstSteps = (s: FirstStepsState): FirstStep[] => [
  { id: 'game', done: s.pathsValid && !!s.gameDir.trim() },
  { id: 'zomboid', done: s.pathsValid && !!s.zomboidDir.trim() },
  { id: 'steam', done: s.steam === true, pending: s.steam === null },
  { id: 'profile', done: !!s.profileName },
  { id: 'look', done: s.lookChosen, optional: true },
];

export const firstStepsProgress = (items: FirstStep[]) => ({ done: items.filter((i) => i.done).length, total: items.length });

/** Shown while something is left to do; gone by itself once complete, or when the player hid it. */
export const showFirstSteps = (items: FirstStep[], hidden: boolean): boolean => !hidden && items.some((i) => !i.done && !i.pending);

export const FIRST_STEPS_HIDDEN_KEY = 'pz_first_steps_hidden';
/** Set when the player changes the look in Settings. */
export const LOOK_CHOSEN_KEY = 'pz_look_chosen';

/** The look counts as chosen once changed in Settings, or when it is not the first one written (a PC from before the key). */
export const lookChosen = (a: Appearance, chosenKey: string | null): boolean => {
  if (chosenKey === '1' || a.bgImage) return true;
  const d = defaultAppearance(a.theme);
  return a.bgBlur !== d.bgBlur || a.bgDim !== d.bgDim || a.paperAs !== d.paperAs || a.glassClear !== d.glassClear || a.paperClear !== d.paperClear || a.reduceEffects !== d.reduceEffects;
};
