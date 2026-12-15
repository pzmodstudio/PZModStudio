import type { Appearance, ThemeId } from '../../theme/appearance';

/**
 * The tour's "try the look" step: theme and text size are previewed on the real app; what the
 * player did not keep goes back to how it was when the step opened.
 */
export interface LookTrial {
  start: Appearance;
  /** Whether "I chose a look" was already marked before the step (the preview marks it). */
  chosenBefore: boolean;
  keptTheme: ThemeId | null;
  keptSize: number | null;
}

export const TOUR_SIZES = [110, 125, 140] as const;

export const startTrial = (start: Appearance, chosenBefore: boolean): LookTrial => ({ start, chosenBefore, keptTheme: null, keptSize: null });

const baseTheme = (t: LookTrial) => t.keptTheme ?? t.start.theme;
const baseSize = (t: LookTrial) => t.keptSize ?? t.start.text.size;

/** What is being tried and not kept yet. */
export const pending = (t: LookTrial, now: Appearance) => ({ theme: now.theme !== baseTheme(t), size: now.text.size !== baseSize(t) });

export const keepTheme = (t: LookTrial, now: Appearance): LookTrial => ({ ...t, keptTheme: now.theme });
export const keepSize = (t: LookTrial, now: Appearance): LookTrial => ({ ...t, keptSize: now.text.size });

/** "Back": the theme or size as it was (or as last kept). */
export const undoTheme = (t: LookTrial, now: Appearance): Appearance => ({ ...now, theme: baseTheme(t), kit: t.keptTheme ? now.kit : t.start.kit });
export const undoSize = (t: LookTrial, now: Appearance): Appearance => ({ ...now, text: { ...now.text, size: baseSize(t) } });

/** Leaving the step: only what was kept stays. */
export const settle = (t: LookTrial, now: Appearance): Appearance => undoSize(t, undoTheme(t, now));

/** Nothing kept: the "look chosen" mark goes back to how it was too. */
export const keepsChosenMark = (t: LookTrial) => t.chosenBefore || t.keptTheme !== null || t.keptSize !== null;
