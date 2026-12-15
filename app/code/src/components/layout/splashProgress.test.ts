import { describe, expect, it } from 'vitest';
import { advance, phaseProgress, rollNames, type InitPhase } from './splashProgress';

describe('splash progress', () => {
  it('starts at 0 and ends at 100', () => {
    expect(phaseProgress('start')).toBe(0);
    expect(phaseProgress('paths')).toBe(0);
    expect(phaseProgress('ready')).toBe(100);
  });

  it('never goes back across a whole start', () => {
    const steps: [InitPhase, number, number][] = [['start', 0, 0], ['paths', 0, 0], ['profiles', 0, 0]];
    for (let d = 0; d <= 400; d += 7) steps.push(['mods', d, 400]);
    steps.push(['mods', 400, 400], ['opening', 0, 0], ['ready', 0, 0]);
    let shown = 0;
    const seen = steps.map(([p, d, t]) => (shown = advance(shown, phaseProgress(p, d, t))));
    expect(seen[0]).toBe(0);
    expect(seen[seen.length - 1]).toBe(100);
    seen.forEach((v, i) => i > 0 && expect(v).toBeGreaterThanOrEqual(seen[i - 1]));
  });

  it('keeps the bar inside its phase when counts overshoot or are unknown', () => {
    expect(phaseProgress('mods', 50, 0)).toBe(phaseProgress('mods'));
    expect(phaseProgress('mods', 900, 400)).toBe(phaseProgress('mods', 400, 400));
    expect(phaseProgress('mods', 400, 400)).toBeLessThanOrEqual(phaseProgress('opening'));
    expect(advance(80, 40)).toBe(80);
  });

  it('rolls the newest names, a few at a time', () => {
    let list = rollNames([], ['a', 'b'], 0);
    list = rollNames(list, ['c', 'd', 'e', 'f', 'g', 'h'], 2);
    expect(list.map((n) => n.name)).toEqual(['d', 'e', 'f', 'g', 'h']);
    expect(new Set(list.map((n) => n.id)).size).toBe(5);
  });
});
