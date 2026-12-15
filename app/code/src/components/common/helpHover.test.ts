import { describe, expect, it } from 'vitest';
import { bindHelpHover, hoverController } from './helpHover';

const at = (clientX: number, clientY: number) => ({ clientX, clientY });
const pointer = (type: string, x: number, y: number) => Object.assign(new Event(type), { clientX: x, clientY: y });

const recorder = () => {
  const log: string[] = [];
  return { log, actions: { show: () => log.push('show'), hide: () => log.push('hide') } };
};

describe('hoverController', () => {
  it('lights on enter and puts out on leave', () => {
    const r = recorder();
    const c = hoverController(r.actions);
    c.enter(at(10, 10));
    c.move(at(14, 10), true);
    c.leave(at(40, 10));
    expect(r.log).toEqual(['show', 'hide']);
    expect(c.on).toBe(false);
  });
  it('keeps the light when the term moved away from a still pointer (the help dodged), until a real move', () => {
    const r = recorder();
    const c = hoverController(r.actions);
    c.enter(at(10, 10));
    c.leave(at(10, 10));
    c.move(at(10, 10), false);
    expect(r.log).toEqual(['show']);
    c.move(at(60, 30), false);
    expect(r.log).toEqual(['show', 'hide']);
  });
  it('lights on keyboard focus and puts out on blur, once with hover too', () => {
    const r = recorder();
    const c = hoverController(r.actions);
    c.focus();
    c.enter(at(1, 1));
    c.leave(at(50, 1));
    expect(r.log).toEqual(['show']);
    c.blur();
    expect(r.log).toEqual(['show', 'hide']);
  });
});

describe('bindHelpHover', () => {
  it('attaches to the term and the window, and detaches everything', () => {
    const term = new EventTarget();
    const win = new EventTarget();
    const r = recorder();
    const off = bindHelpHover(term, win, r.actions, () => false);
    term.dispatchEvent(pointer('pointerenter', 5, 5));
    term.dispatchEvent(pointer('pointerleave', 5, 5));
    win.dispatchEvent(pointer('pointermove', 90, 90));
    term.dispatchEvent(new Event('focus'));
    term.dispatchEvent(new Event('blur'));
    expect(r.log).toEqual(['show', 'hide', 'show', 'hide']);
    off();
    term.dispatchEvent(pointer('pointerenter', 5, 5));
    term.dispatchEvent(new Event('focus'));
    expect(r.log).toEqual(['show', 'hide', 'show', 'hide']);
  });
  it('puts the light out when unbound while lit', () => {
    const term = new EventTarget();
    const r = recorder();
    const off = bindHelpHover(term, new EventTarget(), r.actions, () => false);
    term.dispatchEvent(pointer('pointerenter', 5, 5));
    off();
    expect(r.log).toEqual(['show', 'hide']);
  });
});
