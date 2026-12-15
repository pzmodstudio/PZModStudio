import { describe, expect, it } from 'vitest';
import { scaleFontSizes } from '../../scripts/font-scale.cjs';
import { EASY_READING, easyReadingOn } from './easyReading';
import { defaultText } from './text';

describe('font scale', () => {
  it('scales px, rem and theme sizes by --pz-fs', () => {
    expect(scaleFontSizes('.a{font-size:11px}')).toBe('.a{font-size:calc(11px * var(--pz-fs,1))}');
    expect(scaleFontSizes('.b{font-size: var(--text-xs);}')).toBe('.b{font-size:calc(var(--text-xs) * var(--pz-fs,1));}');
    expect(scaleFontSizes('.c{font:700 12px/1.35 var(--m,monospace)}')).toBe('.c{font:700 calc(12px * var(--pz-fs,1))/1.35 var(--m,monospace)}');
  });

  it('leaves relative sizes, keywords and custom properties alone', () => {
    for (const css of ['.d{font-size:1.2em}', '.e{font:inherit}', '.f{font-size:calc(1em + 2px)}', '.g{--x-font-size:3px}', '.h{font-size:120%}']) expect(scaleFontSizes(css)).toBe(css);
  });

  it('never scales twice', () => {
    const once = scaleFontSizes('.a{font-size:11px}');
    expect(scaleFontSizes(once)).toBe(once);
  });
});

describe('easier reading', () => {
  it('is off by default and on with any of its three settings', () => {
    expect(easyReadingOn(defaultText())).toBe(false);
    expect(easyReadingOn({ ...defaultText(), ...EASY_READING })).toBe(true);
    expect(easyReadingOn({ ...defaultText(), weight: 'bold' })).toBe(true);
    expect(easyReadingOn({ ...defaultText(), size: 90 })).toBe(false);
  });
});
