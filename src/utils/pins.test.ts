import { describe, expect, it } from 'vitest';
import { DEFAULT_PINS, addPin, isPinned, movePin, parsePins, pinGone, pinKey, removePin, stepPin } from './pins';

const state = addPin(addPin(addPin(DEFAULT_PINS, { kind: 'mod', id: 'A', name: 'Mod A' }), { kind: 'save', id: 'Sandbox/W', name: 'W' }), { kind: 'module', id: 'MAPS', name: 'Maps' });
const keys = (s: typeof state) => s.pins.map(pinKey);

describe('parsePins', () => {
  it('starts empty with favourites shown', () => {
    expect(parsePins(null)).toEqual(DEFAULT_PINS);
    expect(parsePins('not json')).toEqual(DEFAULT_PINS);
    expect(parsePins('[1,2]')).toEqual(DEFAULT_PINS);
  });
  it('keeps valid pins once, drops unknown kinds and bad pictures', () => {
    const raw = JSON.stringify({
      favorites: false,
      pins: [
        { kind: 'mod', id: 'A', name: 'Mod A' },
        { kind: 'mod', id: 'A', name: 'again' },
        { kind: 'rocket', id: 'x' },
        { kind: 'profile', id: '' },
        { kind: 'collection', id: '123', img: 'https://steam/x.jpg' },
        { kind: 'workshop', id: '9', name: 'W', img: 'file:///c:/evil' },
        'junk',
      ],
    });
    const s = parsePins(raw);
    expect(s.favorites).toBe(false);
    expect(s.pins).toEqual([
      { kind: 'mod', id: 'A', name: 'Mod A' },
      { kind: 'collection', id: '123', name: '123', img: 'https://steam/x.jpg' },
      { kind: 'workshop', id: '9', name: 'W' },
    ]);
  });
  it('round-trips what it saves', () => {
    expect(parsePins(JSON.stringify(state))).toEqual(state);
  });
});

describe('pinning', () => {
  it('adds at the end and pins again in place with the newer name', () => {
    expect(keys(state)).toEqual(['mod:A', 'save:Sandbox/W', 'module:MAPS']);
    const again = addPin(state, { kind: 'mod', id: 'A', name: 'Renamed' });
    expect(keys(again)).toEqual(keys(state));
    expect(again.pins[0].name).toBe('Renamed');
    expect(isPinned(state, 'save', 'Sandbox/W')).toBe(true);
    expect(isPinned(state, 'mod', 'Sandbox/W')).toBe(false);
  });
  it('removes one', () => {
    expect(keys(removePin(state, 'save:Sandbox/W'))).toEqual(['mod:A', 'module:MAPS']);
  });
});

describe('reorder', () => {
  it('drops before or after a target', () => {
    expect(keys(movePin(state, 'module:MAPS', 'mod:A', false))).toEqual(['module:MAPS', 'mod:A', 'save:Sandbox/W']);
    expect(keys(movePin(state, 'mod:A', 'save:Sandbox/W', true))).toEqual(['save:Sandbox/W', 'mod:A', 'module:MAPS']);
  });
  it('ignores itself and unknown keys', () => {
    expect(movePin(state, 'mod:A', 'mod:A', true)).toBe(state);
    expect(movePin(state, 'mod:Z', 'mod:A', true)).toBe(state);
    expect(movePin(state, 'mod:A', 'mod:Z', true)).toBe(state);
  });
  it('steps up and down and stops at the ends', () => {
    expect(keys(stepPin(state, 'save:Sandbox/W', -1))).toEqual(['save:Sandbox/W', 'mod:A', 'module:MAPS']);
    expect(keys(stepPin(state, 'save:Sandbox/W', 1))).toEqual(['mod:A', 'module:MAPS', 'save:Sandbox/W']);
    expect(stepPin(state, 'mod:A', -1)).toBe(state);
    expect(stepPin(state, 'module:MAPS', 1)).toBe(state);
  });
});

describe('missing targets', () => {
  const save = state.pins[1];
  it('is gone only once its list was read without it', () => {
    expect(pinGone(save, {})).toBe(false);
    expect(pinGone(save, { save: null })).toBe(false);
    expect(pinGone(save, { save: new Set(['Sandbox/W']) })).toBe(false);
    expect(pinGone(save, { save: new Set(['Sandbox/Other']) })).toBe(true);
  });
  it('a gone pin stays in the list until removed', () => {
    expect(pinGone(save, { save: new Set() })).toBe(true);
    expect(isPinned(state, 'save', 'Sandbox/W')).toBe(true);
  });
});
