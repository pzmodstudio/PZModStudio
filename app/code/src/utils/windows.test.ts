import { describe, expect, it } from 'vitest';
import {
  EMPTY_WINS, taskbarFace, webThumb, KeyScope, WIN_MIN, WinsState, assistCandidates, backWin, clampRect, closeKind, closeWin, focusWin, frontWin, keyDown, minimiseWin, mruOrder, navigateWin, openWin,
  outsideClick, outsideRule, placeWin, refitWins, setWinMeta, shownRect, snapWin, stackIndex, switchStep, taskClick, taskbarGroups, toggleMaxWin, winKeyAction, zoneAt, zoneRect,
} from './windows';

const area = { x: 200, y: 60, w: 1200, h: 800 };
const open = (s: WinsState, kind: 'mod' | 'workshop' | 'collection' | 'profile' | 'help', target: string, external = false) => openWin(s, { kind, target, title: target }, area, external);
const three = () => open(open(open(EMPTY_WINS, 'mod', 'A'), 'workshop', '1'), 'mod', 'B');
const byTarget = (s: WinsState, t: string) => s.wins.find((w) => w.target === t)!;

describe('opening and focus', () => {
  it('opens inside the area, each one in front of the last', () => {
    const s = three();
    expect(s.wins.map((w) => w.id)).toEqual(['w1', 'w2', 'w3']);
    expect(frontWin(s)?.target).toBe('B');
    for (const w of s.wins) {
      expect(w.rect.x).toBeGreaterThanOrEqual(area.x);
      expect(w.rect.y + w.rect.h).toBeLessThanOrEqual(area.y + area.h);
    }
  });
  it('the same page again brings its window to front instead of a second one', () => {
    const s = open(three(), 'mod', 'A');
    expect(s.wins).toHaveLength(3);
    expect(frontWin(s)?.target).toBe('A');
  });
  it('focus restores a minimised window, maximised if it was', () => {
    let s = three();
    s = toggleMaxWin(s, 'w1');
    s = minimiseWin(s, 'w1');
    expect(byTarget(s, 'A').state).toBe('minimised');
    expect(frontWin(s)?.target).toBe('B');
    s = focusWin(s, 'w1');
    expect(byTarget(s, 'A').state).toBe('maximised');
    expect(frontWin(s)?.id).toBe('w1');
  });
  it('MRU order follows focus', () => {
    const s = focusWin(three(), 'w2');
    expect(mruOrder(s).map((w) => w.id)).toEqual(['w2', 'w3', 'w1']);
  });
  it('close and close all of a kind', () => {
    expect(closeWin(three(), 'w2').wins.map((w) => w.id)).toEqual(['w1', 'w3']);
    expect(closeKind(three(), 'mod').wins.map((w) => w.kind)).toEqual(['workshop']);
  });
  it('navigates inside a window and back', () => {
    let s = navigateWin(three(), 'w2', { kind: 'collection', target: '9', title: 'Pack' });
    expect(byTarget(s, '9').kind).toBe('collection');
    s = backWin(s, 'w2');
    expect(s.wins[1]).toMatchObject({ kind: 'workshop', target: '1', back: [] });
  });
  it('meta changes only when something is new', () => {
    const s = three();
    expect(setWinMeta(s, 'w1', { title: 'A' })).toBe(s);
    expect(setWinMeta(s, 'w1', { title: 'Alpha', thumb: 'https://x/y.png' }).wins[0]).toMatchObject({ title: 'Alpha', thumb: 'https://x/y.png' });
  });
});

describe('rects, snap and clamp', () => {
  it('clamps inside the area, the minimum winning', () => {
    expect(clampRect({ x: -500, y: 2000, w: 5000, h: 10 }, area)).toEqual({ x: 204, y: 860 - WIN_MIN.h - 4, w: 1192, h: WIN_MIN.h });
  });
  it('halves, quarters and maximise', () => {
    expect(zoneRect('left', area)).toEqual({ x: 200, y: 60, w: 600, h: 800 });
    expect(zoneRect('right', area)).toEqual({ x: 800, y: 60, w: 600, h: 800 });
    expect(zoneRect('bottom-right', area)).toEqual({ x: 800, y: 460, w: 600, h: 400 });
    expect(zoneRect('max', area)).toEqual(area);
  });
  it('finds the zone under the pointer', () => {
    expect(zoneAt({ x: 205, y: 400 }, area)).toBe('left');
    expect(zoneAt({ x: 1395, y: 400 }, area)).toBe('right');
    expect(zoneAt({ x: 205, y: 70 }, area)).toBe('top-left');
    expect(zoneAt({ x: 1395, y: 850 }, area)).toBe('bottom-right');
    expect(zoneAt({ x: 700, y: 65 }, area)).toBe('max');
    expect(zoneAt({ x: 700, y: 400 }, area)).toBeNull();
  });
  it('a snapped window shows in its zone and keeps its floating rect', () => {
    const s = snapWin(three(), 'w1', 'left');
    const w = byTarget(s, 'A');
    expect(shownRect(w, area)).toEqual(zoneRect('left', area));
    expect(w.rect).toEqual(three().wins[0].rect);
    expect(frontWin(s)?.id).toBe('w1');
    expect(shownRect(byTarget(snapWin(s, 'w1', 'max'), 'A'), area)).toEqual(area);
  });
  it('placing by hand unsnaps and clamps', () => {
    const s = placeWin(snapWin(three(), 'w1', 'left'), 'w1', { x: 5000, y: 70, w: 400, h: 300 }, area);
    expect(byTarget(s, 'A')).toMatchObject({ snap: null, state: 'normal', rect: { x: 996, y: 70, w: 400, h: 300 } });
  });
  it('refits when the app shrinks, same object when nothing moved', () => {
    const s = three();
    expect(refitWins(s, area)).toBe(s);
    const small = { x: 0, y: 0, w: 500, h: 400 };
    for (const w of refitWins(s, small).wins) expect(w.rect.x + w.rect.w).toBeLessThanOrEqual(500);
  });
  it('Snap Assist offers the other windows, latest first, not the help', () => {
    const s = open(three(), 'help', 'help', true);
    expect(assistCandidates(s, 'w1').map((w) => w.id)).toEqual(['w3', 'w2']);
  });
});

describe('taskbar', () => {
  it('groups by kind in the order first opened', () => {
    const g = taskbarGroups(three());
    expect(g.map((x) => [x.kind, x.wins.length])).toEqual([['mod', 2], ['workshop', 1]]);
  });
  it('click: minimise the front one, restore a minimised one, else bring it to front', () => {
    let s = three();
    s = taskClick(s, 'w3');
    expect(byTarget(s, 'B').state).toBe('minimised');
    s = taskClick(s, 'w3');
    expect(frontWin(s)?.id).toBe('w3');
    s = taskClick(s, 'w1');
    expect(frontWin(s)?.id).toBe('w1');
  });
});

describe('click outside', () => {
  it('viewers minimise, the help stays', () => {
    expect(outsideRule('mod')).toBe('minimise');
    expect(outsideRule('workshop')).toBe('minimise');
    expect(outsideRule('profile')).toBe('minimise');
    expect(outsideRule('help')).toBe('keep');
    expect(outsideRule('doctor')).toBe('keep');
    const doctor = {kind: 'doctor' as const, target: 'doctor', title: 'Doctor'};
    const pinned = outsideClick(openWin(EMPTY_WINS, doctor, area));
    expect(pinned.wins[0].state).not.toBe('minimised');
    expect(openWin(pinned, doctor, area).wins).toHaveLength(1);
    const s = outsideClick(open(three(), 'help', 'help', true));
    expect(s.wins.map((w) => w.state)).toEqual(['minimised', 'minimised', 'minimised', 'normal']);
  });
});

describe('keyboard', () => {
  const k = (key: string, mods: Partial<{ ctrlKey: boolean; shiftKey: boolean; altKey: boolean; metaKey: boolean }> = {}) => ({ key, ctrlKey: false, shiftKey: false, altKey: false, metaKey: false, ...mods });
  const frame: KeyScope = { inWindow: true, text: false, modal: false };
  const field: KeyScope = { inWindow: true, text: true, modal: false };
  const screen: KeyScope = { inWindow: false, text: false, modal: false };
  const screenText: KeyScope = { inWindow: false, text: true, modal: false };
  it('Ctrl+Tab cycles anywhere there are windows', () => {
    expect(winKeyAction(k('Tab', { ctrlKey: true }), screenText, 2, true)).toBe('cycle');
    expect(winKeyAction(k('Tab', { ctrlKey: true, shiftKey: true }), frame, 2, true)).toBe('cycle-back');
    expect(winKeyAction(k('Tab', { ctrlKey: true }), frame, 0, false)).toBeNull();
  });
  it('Esc closes only from the window, not from its text fields or the screen', () => {
    expect(winKeyAction(k('Escape'), frame, 1, true)).toBe('close');
    expect(winKeyAction(k('Escape'), field, 1, true)).toBeNull();
    expect(winKeyAction(k('Escape'), screen, 1, true)).toBeNull();
  });
  it('Ctrl+W closes unless typing outside the windows', () => {
    expect(winKeyAction(k('w', { ctrlKey: true }), field, 1, true)).toBe('close');
    expect(winKeyAction(k('w', { ctrlKey: true }), screen, 1, true)).toBe('close');
    expect(winKeyAction(k('w', { ctrlKey: true }), screenText, 1, true)).toBeNull();
  });
  it('Ctrl+arrows act unless a text field has focus (there they move by word)', () => {
    expect(winKeyAction(k('ArrowUp', { ctrlKey: true }), frame, 1, true)).toBe('max');
    expect(winKeyAction(k('ArrowDown', { ctrlKey: true }), screen, 1, true)).toBe('min');
    expect(winKeyAction(k('ArrowLeft', { ctrlKey: true }), frame, 1, true)).toBe('snap-left');
    expect(winKeyAction(k('ArrowRight', { ctrlKey: true }), field, 1, true)).toBeNull();
    expect(winKeyAction(k('ArrowRight', { ctrlKey: true }), screen, 1, false)).toBeNull();
  });
  it('a modal or Alt keeps every key', () => {
    expect(winKeyAction(k('Tab', { ctrlKey: true }), { ...frame, modal: true }, 2, true)).toBeNull();
    expect(winKeyAction(k('ArrowLeft', { ctrlKey: true, altKey: true }), frame, 1, true)).toBeNull();
  });
  it('Ctrl+Down: maximised -> floating -> taskbar', () => {
    let s = toggleMaxWin(three(), 'w1');
    s = keyDown(s, 'w1');
    expect(byTarget(s, 'A').state).toBe('normal');
    s = keyDown(snapWin(s, 'w1', 'left'), 'w1');
    expect(byTarget(s, 'A').snap).toBeNull();
    s = keyDown(s, 'w1');
    expect(byTarget(s, 'A').state).toBe('minimised');
  });
  it('the switcher wraps both ways', () => {
    expect(switchStep(2, 3, 1)).toBe(0);
    expect(switchStep(0, 3, -1)).toBe(2);
  });
});

describe('stack', () => {
  it('numbers windows from the back', () => {
    const s = focusWin(three(), 'w1');
    expect(['w1', 'w2', 'w3'].map((id) => stackIndex(s, id))).toEqual([3, 1, 2]);
  });
});

describe('the taskbar button face', () => {
  it('shows the window in front when it is in the group, else the one used last', () => {
    const s = three();
    const mods = s.wins.filter((w) => w.kind === 'mod');
    expect(taskbarFace(mods, byTarget(s, 'A').id)?.target).toBe('A');
    expect(taskbarFace(mods, byTarget(s, '1').id)?.target).toBe('B');
    expect(taskbarFace([], undefined)).toBeUndefined();
  });
  it('uses only a web picture', () => {
    expect(webThumb({ thumb: 'https://steamuserimages-a.akamaihd.net/x.jpg' })).toBe('https://steamuserimages-a.akamaihd.net/x.jpg');
    expect(webThumb({ thumb: 'C:/x.png' })).toBeNull();
    expect(webThumb({})).toBeNull();
  });
});
