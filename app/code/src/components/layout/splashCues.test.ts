import { describe, expect, it } from 'vitest';
import cues from '../../../public/splash/splash.json';
import { cueOpacity, cueShift, cueTop, showContinue, filmVolume, parseSplashInfo, splashPhase } from './splashCues';
import { parseStartupFilm } from '../../services/startupFilm';

const shipped = parseSplashInfo(cues);
const cue = { line: 0, in: 1, fade: 1, hold: 2, out: 5, x: 0.5, y: 0.2, align: 'center' as const };
const held = { ...cue, line: 2, in: 11, hold: null, out: null };

describe('splash film cues', () => {
  it('reads the shipped cues', () => {
    expect(shipped).not.toBeNull();
    expect(shipped?.duration).toBe(69);
    expect(shipped?.loop).toBeNull();
    expect(cues.loopDuration).toBe(shipped?.duration);
    expect(shipped?.phrases.map((c) => c.line)).toEqual([0, 1, 2]);
  });

  it('rejects broken cue files', () => {
    expect(parseSplashInfo(null)).toBeNull();
    expect(parseSplashInfo({ duration: 14, phrases: [] })).toBeNull();
    expect(parseSplashInfo({ duration: 0, phrases: [cue] })).toBeNull();
    expect(parseSplashInfo({ duration: 14, loop: '../x.webm', phrases: [cue] })?.loop).toBeNull();
    expect(parseSplashInfo({ duration: 14, phrases: [{ ...cue, line: 7 }, cue] })?.phrases).toHaveLength(1);
  });

  it('fades in, holds, fades out', () => {
    expect(cueOpacity(cue, 0.5)).toBe(0);
    expect(cueOpacity(cue, 1.5)).toBeCloseTo(0.5);
    expect(cueOpacity(cue, 3)).toBe(1);
    expect(cueOpacity(cue, 4.25)).toBeCloseTo(0.75);
    expect(cueOpacity(cue, 5)).toBe(0);
    expect(cueOpacity(cue, Infinity)).toBe(0);
  });

  it('keeps a held phrase until the splash closes', () => {
    expect(cueOpacity(held, 11.5)).toBeCloseTo(0.5);
    expect(cueOpacity(held, 60)).toBe(1);
    expect(cueOpacity(held, Infinity)).toBe(1);
  });

  it('shows the continue prompt at 100 percent without waiting for the film or the loading flag', () => {
    expect(showContinue(99, true)).toBe(false);
    expect(showContinue(100, true)).toBe(true);
    expect(showContinue(100, false)).toBe(true);
    expect(showContinue(92, false)).toBe(true);
  });

  it('keeps a phrase above the loading panel', () => {
    expect(cueTop(0.16, 1000, 800, 100)).toBe(160);
    expect(cueTop(0.84, 1000, 800, 100)).toBe(750);
    expect(cueTop(0.02, 1000, 800, 100)).toBe(50);
  });

  it('anchors by align', () => {
    expect(cueShift('center')).toBe('translate(-50%, -50%)');
    expect(cueShift('left')).toBe('translate(0, -50%)');
    expect(cueShift('right')).toBe('translate(-100%, -50%)');
  });
});

describe('splash phase', () => {
  const base = { enabled: true, reduced: false, failed: false, ended: false };
  it('plays the film, then the loop', () => {
    expect(splashPhase(base)).toBe('film');
    expect(splashPhase({ ...base, ended: true })).toBe('loop');
  });
  it('falls back to the still splash', () => {
    expect(splashPhase({ ...base, enabled: false })).toBe('static');
    expect(splashPhase({ ...base, reduced: true })).toBe('static');
    expect(splashPhase({ ...base, failed: true, ended: true })).toBe('static');
  });
  it('uses the text intro unless the old film preference was explicitly enabled', () => {
    expect(parseStartupFilm(null)).toBe(false);
    expect(parseStartupFilm('false')).toBe(false);
    expect(parseStartupFilm('true')).toBe(true);
  });
  it('follows the interface sound volume', () => {
    expect(filmVolume({ on: false, volume: 80 })).toBe(0);
    expect(filmVolume({ on: true, volume: 0 })).toBe(0);
    expect(filmVolume({ on: true, volume: 40 })).toBeCloseTo(0.4);
  });
});
