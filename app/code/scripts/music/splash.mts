import { type Stereo, hz } from '../../../engine/src/music/core.mts';
import { SCALES, chord } from '../../../engine/src/music/theory.mts';
import { drone } from '../../../engine/src/music/voices.mts';
import { stack, timeline } from '../../../engine/src/music/pattern.mts';
import { type Ev } from '../../../engine/src/music/vary.mts';
import { perform, steady } from '../../../engine/src/music/perform.mts';
import { fromNumber } from '../../../engine/src/music/frac.mts';
import { HOLLOW, VOICES, finish, type Place } from './style.mts';

const ROOT = 50, SC = SCALES.minor, BPM = 60, CYCLE = (4 * 60) / BPM;
const at = (t: number, dur: number, v: Ev) => ({ b: fromNumber(t / CYCLE), e: fromNumber((t + dur) / CYCLE), v });

const SPANS = [[0, 0, 5.5], [5, 5, 10.5], [2, 10, 16]] as const;
export const SPLASH_MOTIFS = [
  { at: 1, notes: [69, 74, 72], durs: [1, 1.5, 2] },
  { at: 6, notes: [70, 69, 65], durs: [1, 1, 2.5] },
  { at: 11, notes: [72, 76, 77], durs: [1, 1, 3.5] },
] as const;

const PLACES: Record<string, Place> = {
  gtr: { az: -30, dist: 2.2, gain: 0.42 },
  fid: { az: 35, dist: 3.5, gain: 0.32, el: 5 },
  pad: { az: 0, dist: 7, gain: 0.16, el: 15 },
  bell: { az: 60, dist: 5, gain: 0.12, el: 10 },
  low: { az: -20, dist: 6, gain: 0.05, el: -5 },
  fifth: { az: 30, dist: 6, gain: 0.04, el: -5 },
};

function scoreEvents(seconds: number) {
  const out: ReturnType<typeof at>[] = [];
  SPANS.forEach(([deg, a, b]) => {
    const ch = chord(SC, deg, ROOT + 12);
    ch.forEach((m) => out.push(at(a, b - a + 1, { s: 'pad', bus: 'pad', midi: m, cutoff: 540, attack: 2, release: 2.5, gain: 0.5 })));
    const tones = [ch[0] - 12, ch[1], ch[2], ch[0] + 12, ch[2], ch[1]];
    for (let t = Math.max(0.5, a), k = 0; t < Math.min(b, seconds - 1.5); t += 0.5, k++) {
      out.push(at(t, 0.5, { s: 'guitar', bus: 'gtr', midi: tones[k % tones.length], bright: 0.38, ring: 2.6, gain: (k % 6 === 0 ? 0.8 : 0.5) * Math.min(1, 0.4 + t / 6) }));
    }
  });
  SPLASH_MOTIFS.forEach(({ at: t0, notes, durs }) => {
    let t = t0;
    notes.forEach((m, j) => {
      out.push(at(t, durs[j], { s: 'strings', bus: 'fid', midi: m, attack: 0.45, release: 1.6, cutoff: 2000, gain: 0.55 }));
      t += durs[j];
    });
  });
  out.push(at(11, 1, { s: 'bell', bus: 'bell', bell: 'tine', midi: 89, ring: 4, gain: 0.4 }));
  out.push(at(0, 10.5, { s: 'drone', bus: 'low', midi: ROOT - 24, gain: 1 }));
  out.push(at(10, seconds - 9, { s: 'drone', bus: 'low', midi: ROOT - 21, gain: 1 }));
  return out;
}

export function splashScore(seconds = 14, seed = 23, rate = 48000): Stereo {
  const cycles = seconds / CYCLE, p = timeline(scoreEvents(seconds), fromNumber(cycles + 2));
  const r = perform(p, { voices: VOICES, from: 0, to: cycles, clock: steady(BPM, 4), rate, seed, wrap: false, tail: 8 });
  const y = finish(rate, r.buses, PLACES, seed, 0.75, HOLLOW, false), keep = Math.round(seconds * rate);
  return { rate, L: y.L.slice(0, keep), R: y.R.slice(0, keep) };
}

const steadyDrone = (rate: number, f: number, sec: number, seed: number) =>
  drone(rate, Math.max(1, Math.round(f * sec)) / sec, sec + 8, seed).subarray(Math.round(4 * rate), Math.round((4 + sec) * rate));

export function splashBed(beats = 8, seed = 23, rate = 48000): Stereo {
  const sec = (beats * 60) / BPM, cycles = sec / CYCLE, ch = chord(SC, 2, ROOT + 12);
  const ev = [
    ...[0, sec / 2].flatMap((t) => ch.map((m) => at(t, sec / 2 + 2, { s: 'pad', bus: 'pad', midi: m, cutoff: 500, attack: sec / 2, release: 2, gain: 0.56 }))),
    ...[77, 81, 84, 79].map((m, k) => at((k * sec) / 4, 1, { s: 'guitar', bus: 'gtr', midi: m, bright: 0.25, pick: 0.5, ring: 3, gain: 0.45 })),
  ];
  const r = perform(stack(timeline(ev, fromNumber(cycles))), { voices: VOICES, from: 0, to: cycles, clock: steady(BPM, 4), rate, seed, wrap: true });
  r.buses.low = Float64Array.from(steadyDrone(rate, hz(ROOT - 21), sec, seed + 1));
  r.buses.fifth = Float64Array.from(steadyDrone(rate, hz(ROOT - 14), sec, seed + 2));
  return finish(rate, r.buses, PLACES, seed, 0.75, HOLLOW, true);
}
