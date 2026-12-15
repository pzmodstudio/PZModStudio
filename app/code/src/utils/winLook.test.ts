import { describe, expect, it } from 'vitest';
import { MIN_CONTRAST } from '../theme/text';
import {
  EMPTY_WIN_LOOKS, MAX_OWN, PICTURE_ALPHA, imageKey, isDefaultWinLooks, lookFor, lookScope, lookToEdit, ownFromKind, parseWinLooks, resolveWinLook, setKindLook, setOwnLook, wantedAlpha, winFrameStyle, worstContrast,
} from './winLook';

const BODY = '#cbd5e1';

describe('window looks, kept per kind and per window', () => {
  it('a kind look is shared by every window of that kind', () => {
    const s = setKindLook(EMPTY_WIN_LOOKS, 'mod', { surface: 'paper', alpha: 0.9 });
    expect(lookFor(s, 'mod', 'A').look).toEqual({ surface: 'paper', alpha: 0.9 });
    expect(lookFor(s, 'mod', 'B')).toEqual({ look: { surface: 'paper', alpha: 0.9 }, own: false });
    expect(lookFor(s, 'workshop', '1').look).toEqual({});
  });

  it('one window can keep its own look, over its kind', () => {
    const kind = setKindLook(EMPTY_WIN_LOOKS, 'mod', { surface: 'paper' });
    const { looks } = setOwnLook(kind, 'mod', 'Brita', { surface: 'crt' });
    expect(lookFor(looks, 'mod', 'Brita')).toEqual({ look: { surface: 'crt' }, own: true });
    expect(lookFor(looks, 'mod', 'Other').look.surface).toBe('paper');
    expect(lookFor(setOwnLook(looks, 'mod', 'Brita', null).looks, 'mod', 'Brita').own).toBe(false);
  });

  it('round-trips through storage and drops what is broken', () => {
    let s = setKindLook(EMPTY_WIN_LOOKS, 'workshop', { surface: 'glass', alpha: 0.5, image: `${imageKey('workshop')}.png`, imageAt: 3, dim: 60 });
    s = setOwnLook(s, 'profile', 'p1', { alpha: 0.8 }).looks;
    expect(parseWinLooks(JSON.stringify(s))).toEqual(s);
    const bad = parseWinLooks(JSON.stringify({ kinds: { help: { surface: 'paper' }, mod: { surface: 'neon', alpha: 7, image: '../x.png' } }, wins: { 'nope:1': { alpha: 0.5 } } }));
    expect(bad).toEqual({ kinds: { mod: { alpha: 1 } }, wins: {} });
    expect(isDefaultWinLooks(parseWinLooks('not json'))).toBe(true);
  });

  it('keeps at most MAX_OWN single-window looks, the oldest picture cleared', () => {
    let s = setOwnLook(EMPTY_WIN_LOOKS, 'mod', 'first', { image: `${imageKey('mod', 'first')}.jpg` }).looks;
    let dropped: string[] = [];
    for (let i = 0; i < MAX_OWN; i++) ({ looks: s, dropped } = setOwnLook(s, 'mod', `m${i}`, { alpha: 0.9 }));
    expect(Object.keys(s.wins)).toHaveLength(MAX_OWN);
    expect(dropped).toEqual([imageKey('mod', 'first')]);
    expect(imageKey('mod', 'first')).toMatch(/^win-mod-[a-z0-9]+$/);
  });
});

describe('window look readability guard', () => {
  it('a solid window is left as asked', () => {
    const r = resolveWinLook({ surface: 'glass' }, 'classic', BODY, false);
    expect(r.alpha).toBe(1);
    expect(r.clamped).toBe(false);
  });

  it('see-through paper is raised until its dark ink reads (AA)', () => {
    const r = resolveWinLook({ surface: 'paper', alpha: 0.3 }, 'survival', BODY, false);
    expect(r.clamped).toBe(true);
    expect(r.ratio).toBeGreaterThanOrEqual(MIN_CONTRAST);
    expect(worstContrast(r.ink, r.bg, r.alpha - 0.05, ['#000000', '#64748b', '#1e293b'])).toBeLessThan(MIN_CONTRAST);
  });

  it('a picture behind counts as anything from white to black, under its darkness', () => {
    const r = resolveWinLook({ surface: 'glass', alpha: 0.3, image: 'kind-mod.png', dim: 20 }, 'classic', BODY, false);
    expect(r.ratio).toBeGreaterThanOrEqual(MIN_CONTRAST);
    expect(r.alpha).toBeGreaterThan(0.3);
  });

  it('without blur a see-through window stays at least 70% solid', () => {
    expect(resolveWinLook({ alpha: 0.3 }, 'classic', BODY, true).alpha).toBeGreaterThanOrEqual(0.7);
  });
});

describe('what the look panel changes', () => {
  it('edits the look the window shows: its own when it has one, else its kind', () => {
    const kind = setKindLook(EMPTY_WIN_LOOKS, 'profile', { surface: 'paper' });
    expect(lookScope(kind, 'profile', 'p1')).toBe('kind');
    expect(lookToEdit(kind, 'profile', 'p1', 'kind')).toEqual({ surface: 'paper' });
    const own = setOwnLook(kind, 'profile', 'p1', { surface: 'crt' }).looks;
    expect(lookScope(own, 'profile', 'p1')).toBe('own');
    expect(lookScope(own, 'profile', 'p2')).toBe('kind');
    expect(lookToEdit(own, 'profile', 'p1', 'own')).toEqual({ surface: 'crt' });
    // A change to the kind with "every window" chosen reaches a window that follows the kind.
    const changed = setKindLook(own, 'profile', { surface: 'folder' });
    expect(lookFor(changed, 'profile', 'p2').look.surface).toBe('folder');
  });

  it('a window made its own starts as its kind, without the kind picture file', () => {
    expect(ownFromKind({ surface: 'glass', alpha: 0.6, image: 'kind-profile.png', imageAt: 3, dim: 40 })).toEqual({ surface: 'glass', alpha: 0.6, dim: 40 });
    expect(ownFromKind(undefined)).toEqual({});
  });

  it('a picture shows at once: over a picture the surface is see-through unless set', () => {
    expect(wantedAlpha({})).toBe(1);
    expect(wantedAlpha({ image: 'kind-mod.png' })).toBe(PICTURE_ALPHA);
    expect(wantedAlpha({ image: 'kind-mod.png', alpha: 0.9 })).toBe(0.9);
    const r = resolveWinLook({ image: 'kind-mod.png' }, 'classic', BODY, false);
    expect(r.alpha).toBeLessThan(1);
    expect(r.ratio).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  it('draws the picture under the tint, and blur only when see-through', () => {
    const solid = resolveWinLook({ surface: 'paper' }, 'classic', BODY, false);
    expect(winFrameStyle(solid, null, false)).toEqual({ background: 'rgb(239 230 204 / 1)', backdropFilter: 'none' });
    const clear = resolveWinLook({ surface: 'glass', alpha: 0.5 }, 'survival', BODY, false);
    expect(winFrameStyle(clear, null, false).backdropFilter).toMatch(/blur/);
    expect(winFrameStyle(clear, null, true).backdropFilter).toBe('none');
    const pic = winFrameStyle(resolveWinLook({ image: 'kind-mod.png' }, 'classic', BODY, false), 'data:image/png;base64,AA', false);
    expect(pic.background).toMatch(/url\("data:image\/png;base64,AA"\)$/);
    expect(pic.background).toMatch(/^linear-gradient\(rgb\(2 6 23 \/ 0\.\d+\)/);
  });
});
