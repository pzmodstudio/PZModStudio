import { describe, expect, it } from 'vitest';
import { saysNothingToDo } from './cardActions';

describe('cards that say nothing to do offer no switch', () => {
  it('reads the card\'s own action', () => {
    expect(saysNothingToDo({ recommended_action: 'Nothing to do: the mod handled it itself.' })).toBe(true);
    expect(saysNothingToDo({ recommended_action: 'Nothing to do to play. If a line matters, update it.' })).toBe(true);
    expect(saysNothingToDo({ recommended_action: 'Nothing to do unless something misbehaves in game.' })).toBe(false);
    expect(saysNothingToDo({ recommended_action: 'Switch X off and try again.' })).toBe(false);
    expect(saysNothingToDo({})).toBe(false);
  });
});
