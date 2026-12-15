import { rng } from '../../../engine/src/math/noise.mts';
import { SCALES, melody } from '../../../engine/src/music/theory.mts';
import { type Pat, stack, fmap, filter, timeline, slow, pure } from '../../../engine/src/music/pattern.mts';
import { type Ev, curve, layer, rand } from '../../../engine/src/music/vary.mts';
import { mini } from '../../../engine/src/music/mini.mts';
import { num, fromNumber } from '../../../engine/src/music/frac.mts';
import { type Song, PORCH, HOLLOW, harmony, barOf } from './style.mts';

const lineOf = (notes: { t: number; dur: number; midi: number; vel: number }[], beats: number, cycles: number, v: (n: { midi: number; vel: number; t: number }) => Ev) =>
  timeline(notes.map((n) => ({ b: fromNumber(n.t / beats), e: fromNumber((n.t + n.dur) / beats), v: v(n) })), cycles);

const nudge = (seed: number, ms: number, p: Pat<Ev>) => fmap((v, h) => ({ ...v, nudge: (v.nudge ?? 0) + ((rand(seed, h.b) - 0.5) * ms) / 1000 }), p);

export function porchLight(seed: number): Song {
  const C = 16, root = 43, SC = SCALES.major, bar = barOf(C);
  const H = harmony(SC, root, [0, 0, 4, 4, 5, 5, 3, 4, 0, 0, 3, 3, 5, 4, 0, 0], 62);
  const T = curve([[0, 0.3], [6, 0.6], [11, 0.85], [16, 0.3]], C);
  const tones = (i: number, c: number) => {
    const { ch, bass } = H[c];
    return [bass + 12, bass + 19, bass + 24, 0, ch[0] + 12, ch[1] + 12, ch[2] + 12][i];
  };
  const travis = mini('<[0 4 1 5 2 6 1 5] [0 5 1 4 2 6 1 4]>');
  const gtr = nudge(seed + 1, 14, fmap((i: number, h) => ({ s: 'guitar', bus: 'gtr', midi: tones(i, bar(h)), bright: i < 3 ? 0.32 : 0.48, gain: i < 3 ? 0.85 : 0.55 + 0.2 * T(num(h.b)), ring: 2.4 }), travis));
  const notes = melody(SC, root + 12, H.map((x) => x.d), { r: rng(seed + 9), rhythm: [[0, 1.5], [1.5, 0.5], [2, 1], [3, 1]], octave: 1 });
  const lead = layer(0.5, T, lineOf(notes, 4, C, (n) => ({ s: 'piano', bus: 'pno', midi: n.midi, vel: 0.35 * n.vel, ring: 3, gain: 0.8 * n.vel })));
  const pads = stack(...[0, 1, 2].map((k) => fmap((_, h) => ({ s: 'pad', bus: 'pad', midi: H[bar(h)].ch[k], cutoff: 480, attack: 1.2, release: 2, gain: 0.45 }), pure(0))));
  return {
    pat: stack(gtr, lead, pads), bpm: 76, beats: 4, cycles: C, width: 0.7, style: PORCH,
    buses: { gtr: { az: -28, dist: 1.8, gain: 0.55 }, pno: { az: 38, dist: 3, gain: 0.32 }, pad: { az: 0, dist: 5, gain: 0.1, el: 10 } },
  };
}

export function creekHollow(seed: number): Song {
  const C = 16, root = 50, SC = SCALES.mixolydian, bar = barOf(C);
  const H = harmony(SC, root, [0, 0, 6, 0, 0, 3, 6, 0, 3, 3, 0, 6, 0, 6, 3, 0], 67);
  const T = curve([[0, 0.25], [8, 0.75], [12, 0.9], [16, 0.25]], C);
  const roll = mini('<[0 1 2 0 1 2 0 1] [0 2 1 0 2 1 2 1] [2 1 0 2 1 0 1 2] [0 1 2 0 1 2 1 2]>');
  const banjo = nudge(seed + 2, 10, fmap((i: number, h) => ({ s: 'dulcimer', bus: 'dul', midi: H[bar(h)].ch[i] + 12, bright: 0.55 + 0.15 * T(num(h.b)), gain: (i === 0 ? 0.8 : 0.55) * (0.6 + 0.4 * T(num(h.b))) }), roll));
  const thin = filter((h) => rand(seed + 3, h.b) >= 0.35 * (1 - T(num(h.b))), banjo);
  const notes = melody(SC, root + 12, H.map((x) => x.d), { r: rng(seed + 5), rhythm: [[0, 2], [2, 1], [3, 1]], octave: 1 });
  const fiddle = layer(0.45, T, lineOf(notes, 4, C, (n) => ({ s: 'strings', bus: 'fid', midi: n.midi, attack: 0.35, release: 1.2, cutoff: 2200, gain: 0.5 * n.vel })));
  const drone = (midi: number, bus: string) => fmap(() => ({ s: 'drone', bus, part: 'low', midi, gain: 1, legato: 1.3 }), slow(8, pure(0)));
  const bass = fmap((_, h) => ({ s: 'guitar', bus: 'bass', midi: H[bar(h)].bass, bright: 0.25, ring: 2.5, gain: 0.8 }), mini('0 ~ 0 ~'));
  return {
    pat: stack(thin, fiddle, bass, drone(root - 24, 'low'), drone(root - 17, 'fifth')), bpm: 88, beats: 4, cycles: C, width: 0.8, style: HOLLOW,
    buses: { dul: { az: -35, dist: 2.2, gain: 0.48 }, fid: { az: 45, dist: 3.5, gain: 0.3, el: 5 }, bass: { az: -10, dist: 2.5, gain: 0.35 }, low: { az: -40, dist: 6, gain: 0.05 }, fifth: { az: 40, dist: 6, gain: 0.04 } },
  };
}

export function longRoad(seed: number): Song {
  const C = 16, root = 52, SC = SCALES.dorian, bar = barOf(C);
  const H = harmony(SC, root, [0, 0, 3, 3, 6, 6, 0, 0, 2, 2, 3, 3, 6, 6, 3, 0], 60);
  const T = curve([[0, 0.2], [4, 0.45], [10, 0.95], [14, 0.7], [16, 0.2]], C);
  const strum = mini('[0 ~ 0 1 ~ 1 0 1]');
  const chords = stack(...[0, 1, 2].map((k) => fmap((up: number, h) => ({ s: 'guitar', bus: 'gtr', midi: H[bar(h)].ch[up ? 2 - k : k], nudge: (up ? 2 - k : k) * 0.011, bright: up ? 0.5 : 0.4, ring: 1.6, gain: (up ? 0.38 : 0.55) * (0.6 + 0.4 * T(num(h.b))) }), strum)));
  const bass = fmap((i: number, h) => ({ s: 'bass', bus: 'bass', midi: H[bar(h)].bass + (i ? 7 : 0), cutoff: 520, gain: 0.55 }), mini('0 ~ 1 ~'));
  const swell = layer(0.4, T, stack(...[0, 1, 2].map((k) => fmap((_, h) => ({ s: 'strings', bus: 'str', midi: H[bar(h)].ch[k] + 12, attack: 1.6, release: 2, cutoff: 1000 + 800 * T(num(h.b)), gain: 0.4 * T(num(h.b)) }), slow(2, pure(0))))));
  const notes = melody(SC, root, H.map((x) => x.d), { r: rng(seed + 11), rhythm: [[0, 1], [1, 1], [2, 1.5], [3.5, 0.5]], octave: 1 });
  const lead = layer(0.6, T, lineOf(notes, 4, C, (n) => ({ s: 'piano', bus: 'pno', midi: n.midi, vel: 0.4 * n.vel, ring: 2.5, gain: 0.75 * n.vel })));
  const kick = fmap(() => ({ s: 'kick', bus: 'drm', gain: 0.35 }), layer(0.5, T, mini('0 ~ ~ ~ 0 ~ ~ ~')));
  return {
    pat: stack(chords, bass, swell, lead, kick), bpm: 92, beats: 4, cycles: C, width: 0.85, style: HOLLOW,
    buses: { gtr: { az: -30, dist: 2, gain: 0.45 }, bass: { az: 0, dist: 2.5, gain: 0.28 }, str: { az: 55, dist: 5, gain: 0.26, el: 10 }, pno: { az: 25, dist: 3, gain: 0.34 }, drm: { az: 0, dist: 4, gain: 0.25 } },
  };
}
