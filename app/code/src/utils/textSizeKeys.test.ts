import { describe, expect, it } from 'vitest';
import { nextTextSize, textSizeKey } from './textSizeKeys';

const k = (key: string, code: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = { ctrlKey: true }) => ({ key, code, ctrlKey: false, metaKey: false, altKey: false, ...mods });

describe('text size keys', () => {
  it('reads Ctrl + plus, minus and 0 on any keyboard, also the number pad', () => {
    expect(textSizeKey(k('=', 'Equal'))).toBe('up');
    expect(textSizeKey(k('+', 'BracketRight'))).toBe('up');
    expect(textSizeKey(k('+', 'NumpadAdd'))).toBe('up');
    expect(textSizeKey(k('-', 'Slash'))).toBe('down');
    expect(textSizeKey(k('-', 'NumpadSubtract'))).toBe('down');
    expect(textSizeKey(k('0', 'Digit0'))).toBe('reset');
    expect(textSizeKey(k('0', 'Numpad0', { metaKey: true }))).toBe('reset');
  });

  it('leaves other keys and AltGr alone', () => {
    expect(textSizeKey(k('+', 'Equal', {}))).toBeNull();
    expect(textSizeKey(k('+', 'Equal', { ctrlKey: true, altKey: true }))).toBeNull();
    expect(textSizeKey(k('f', 'KeyF'))).toBeNull();
    expect(textSizeKey(k('1', 'Digit1'))).toBeNull();
  });

  it('steps by 10 within the limits and goes back to normal', () => {
    const lim = [90, 150] as const;
    expect(nextTextSize(110, 'up', lim, 110)).toBe(120);
    expect(nextTextSize(115, 'up', lim, 110)).toBe(120);
    expect(nextTextSize(115, 'down', lim, 110)).toBe(110);
    expect(nextTextSize(150, 'up', lim, 110)).toBe(150);
    expect(nextTextSize(90, 'down', lim, 110)).toBe(90);
    expect(nextTextSize(140, 'reset', lim, 110)).toBe(110);
  });
});
