import { rng } from '../../../engine/src/math/noise.mts';
import { SCALES, melody, degree } from '../../../engine/src/music/theory.mts';
import { type Pat, stack, fmap, filter, timeline, slow, pure } from '../../../engine/src/music/pattern.mts';
import { type Ev, curve, layer, rand } from '../../../engine/src/music/vary.mts';
import { mini } from '../../../engine/src/music/mini.mts';
import { num, floor, fromNumber } from '../../../engine/src/music/frac.mts';
import { type Song, RADIO, HOLLOW, CHAPEL, harmony, barOf } from './style.mts';

const lineOf = (notes: { t: number; dur: number; midi: number; vel: number }[], beats: number, cycles: number, v: (n: { midi: number; vel: number; t: number }) => Ev) =>
  timeline(notes.map((n) => ({ b: fromNumber(n.t / beats), e: fromNumber((n.t + n.dur) / beats), v: v(n) })), cycles);

const swing = (amount: number, beat: number, p: Pat<Ev>) => fmap((v, h) => ({ ...v, nudge: (v.nudge ?? 0) + (Math.round(num(h.b) * 8) % 2 ? amount * beat : 0) }), p);

export function lastBroadcast(seed: number): Song {
  const C = 16, root = 45, SC = SCALES.minor, bar = barOf(C), bpm = 68, beat = 60 / bpm;
  const H = harmony(SC, root, [0, 0, 3, 0, 3, 3, 0, 0, 4, 3, 0, 4, 5, 3, 4, 4], 60, true);
  const T = curve([[0, 0.35], [8, 0.8], [12, 0.6], [16, 0.35]], C);
  const bass = fmap((i: number, h) => ({ s: 'bass', bus: 'bass', midi: H[bar(h)].bass + [0, 7, 10, 7][i], cutoff: 420, gain: 0.6 }), mini('0 ~ 1 ~ 2 ~ 3 ~'));
  const kick = fmap(() => ({ s: 'kick', bus: 'drm', gain: 0.4 }), mini('0 ~ ~ ~ 0 ~ ~ ~'));
  const brush = fmap(() => ({ s: 'brush', bus: 'drm', gain: 0.32, len: 0.18 }), mini('~ 0 ~ 0'));
  const hats = swing(0.16, beat, fmap((_, h) => ({ s: 'hat', bus: 'hat', gain: 0.1 + 0.08 * rand(seed + 4, h.b) }), mini('0 0 0 0 0 0 0 0')));
  const stabs = stack(...[0, 1, 2, 3].map((k) => fmap((_, h) => ({ s: 'epiano', bus: 'ep', midi: H[bar(h)].ch[k], index: 1.2 + 0.6 * T(num(h.b)), nudge: k * 0.006, gain: 0.42 }), mini('~ 0 ~ ~ ~ 0 ~ ~'))));
  const notes = melody(SCALES.pentaMinor, root + 12, H.map((x) => Math.round((x.d * 5) / 7)), { r: rng(seed + 13), rhythm: [[0.5, 0.5], [1, 1], [2.5, 1], [3.5, 0.5]], octave: 0 });
  const licks = layer(0.55, T, lineOf(notes, 4, C, (n) => ({ s: 'guitar', bus: 'gtr', midi: n.midi, bright: 0.55, ring: 1.8, gain: 0.7 * n.vel })));
  return {
    pat: stack(bass, kick, brush, hats, stabs, licks), bpm, beats: 4, cycles: C, width: 0.6, style: RADIO,
    buses: { bass: { az: -5, dist: 2, gain: 0.4 }, drm: { az: 10, dist: 3, gain: 0.3 }, hat: { az: 35, dist: 3, gain: 0.18 }, ep: { az: -40, dist: 2.5, gain: 0.32 }, gtr: { az: 45, dist: 2.2, gain: 0.34 } },
  };
}

export function lampWindow(seed: number): Song {
  const C = 16, root = 64, SC = SCALES.minor, bar = barOf(C);
  const degs = [0, 0, 5, 5, 3, 3, 4, 4, 0, 0, 5, 2, 3, 4, 0, 0];
  const H = harmony(SC, root - 24, degs, 52);
  const T = curve([[0, 0.3], [8, 0.8], [16, 0.3]], C);
  const notes = melody(SC, root - 12, degs, { r: rng(seed + 17), beats: 3, rhythm: [[0, 1], [1, 0.5], [1.5, 0.5], [2, 1]], octave: 1 });
  const box = lineOf(notes, 3, C, (n) => ({ s: 'bell', bus: 'box', bell: 'tine', midi: n.midi, ring: 1.8, gain: 0.55 * n.vel }));
  const sparse = filter((h) => (Math.round(num(h.b) * 3) % 3 === 0) || rand(seed + 2, h.b) >= 0.3 * (1 - T(num(h.b))), box);
  const low = fmap((k: number, h) => ({ s: 'bell', bus: 'low', bell: 'tine', midi: degree(SC, root - 24, degs[bar(h)]) + (k ? 7 : 0), ring: 2.4, gain: k ? 0.35 : 0.6 }), mini('0 ~ 1'));
  const strs = stack(...[0, 1, 2].map((k) => fmap((_, h) => ({ s: 'strings', bus: 'str', midi: H[bar(h)].ch[k] + 12, attack: 3, release: 3, cutoff: 800 + 500 * T(num(h.b)), gain: 0.35 + 0.2 * T(num(h.b)) }), slow(2, pure(0)))));
  const drone = fmap(() => ({ s: 'drone', bus: 'drn', part: 'low', midi: root - 36, gain: 1, legato: 1.3 }), slow(8, pure(0)));
  return {
    pat: stack(sparse, low, strs, drone), bpm: 66, beats: 3, cycles: C, width: 0.7, style: HOLLOW,
    buses: { box: { az: 15, dist: 1.6, gain: 0.42, el: -5 }, low: { az: -30, dist: 2.4, gain: 0.3 }, str: { az: 140, dist: 7, gain: 0.22, el: 10 }, drn: { az: 0, dist: 6, gain: 0.05 } },
  };
}

export function chapelDusk(seed: number): Song {
  const C = 12, root = 53, SC = SCALES.major, bar = barOf(C);
  const H = harmony(SC, root, [0, 3, 0, 4, 5, 3, 1, 4, 0, 3, 4, 0], 64);
  const T = curve([[0, 0.3], [6, 0.85], [12, 0.3]], C);
  const hymn = stack(...[0, 1, 2].map((k) => fmap((_, h) => ({ s: 'organ', bus: 'org', midi: H[bar(h)].ch[k], legato: 1.02, release: 0.6, gain: 0.5 }), pure(0))));
  const pedal = fmap((_, h) => ({ s: 'organ', bus: 'ped', midi: H[bar(h)].bass, legato: 1.02, release: 0.8, gain: 0.55 }), pure(0));
  const notes = melody(SC, root, H.map((x) => x.d), { r: rng(seed + 19), rhythm: [[0, 2], [2, 1], [3, 1]], octave: 1 });
  const voice = layer(0.5, T, lineOf(notes, 4, C, (n) => ({ s: 'strings', bus: 'str', midi: n.midi, attack: 0.6, release: 2, cutoff: 1600, gain: 0.45 * n.vel })));
  const bells = fmap((_, h) => ({ s: 'bell', bus: 'bell', bell: 'church', midi: root + (floor(h.b) % 8 ? 7 : 0), ring: 6, gain: 0.3 }), filter((h) => floor(h.b) % 6 === 0, pure(0)));
  return {
    pat: stack(hymn, pedal, voice, bells), bpm: 54, beats: 4, cycles: C, width: 0.9, style: CHAPEL,
    buses: { org: { az: 0, dist: 6, gain: 0.32, el: 12 }, ped: { az: 0, dist: 7, gain: 0.25, el: 5 }, str: { az: -40, dist: 5, gain: 0.25 }, bell: { az: 70, dist: 12, gain: 0.08, el: 20 } },
  };
}
