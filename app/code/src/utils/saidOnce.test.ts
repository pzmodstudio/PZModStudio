import { describe, expect, it } from 'vitest';
import { calmNote, isFolderError, saidOnce } from './saidOnce';

describe('saidOnce', () => {
  it('recognises the missing and not-chosen Zomboid folder codes', () => {
    expect(isFolderError('zomboid_missing: C:/x')).toBe(true);
    expect(isFolderError(new Error('zomboid_not_chosen: nothing'))).toBe(true);
    expect(isFolderError('Error: zomboid_missing: gone')).toBe(true);
    expect(isFolderError('os error 2')).toBe(false);
    expect(isFolderError(null)).toBe(false);
  });

  it('says a thing once, not on every poll, and again after it was cleared', () => {
    const said = saidOnce();
    expect(said.first('no folder')).toBe(true);
    expect(said.first('no folder')).toBe(false);
    expect(said.first('no folder')).toBe(false);
    expect(said.first('another')).toBe(true);
    said.reset();
    expect(said.first('another')).toBe(true);
  });

  it('keeps the very same note when a poll brings the same words', () => {
    const first = { ok: false, text: 'no folder' };
    expect(calmNote(null, first)).toBe(first);
    expect(calmNote(first, { ok: false, text: 'no folder' })).toBe(first);
    const next = { ok: false, text: 'other' };
    expect(calmNote(first, next)).toBe(next);
    const okNote = { ok: true, text: 'no folder' };
    expect(calmNote(first, okNote)).toBe(okNote);
  });
});
