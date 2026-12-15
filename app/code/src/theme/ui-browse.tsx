import type { IssueState } from '../types';

/**
 * Marker classes for elements that keep their Classic classes as they were: only Survival restyles
 * them (the block at the end of components.css). A card is glass there, tinted by its tone.
 */
export const TONE = {
  red: 'pz-tone-red',
  amber: 'pz-tone-amber',
  green: 'pz-tone-green',
  sky: 'pz-tone-sky',
  violet: 'pz-tone-violet',
  slate: '',
} as const;

/** A finding's state as a card tone. */
export const STATE_TONE: Record<IssueState, string> = {
  act: TONE.red,
  recommended: TONE.amber,
  info: TONE.slate,
  handled: TONE.green,
};
