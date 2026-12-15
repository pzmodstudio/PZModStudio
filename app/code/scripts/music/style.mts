import { rng } from '../../../engine/src/math/noise.mts';
import { type Stereo, stereo } from '../../../engine/src/music/core.mts';
import { tape } from '../../../engine/src/music/voices.mts';
import { reverb, tilt } from '../../../engine/src/music/mix.mts';
import { type Room, inRoom, spotIn } from '../../../engine/src/music/space.mts';
import { type Make, perform, steady } from '../../../engine/src/music/perform.mts';
import { BAND } from '../../../engine/src/music/band.mts';
import { organ } from '../../../engine/src/music/organ.mts';
import { pluck, fm, snare, svf } from '../../../engine/src/music/instruments.mts';
import { progression, chord, voiceLead, degree } from '../../../engine/src/music/theory.mts';
import { type Pat } from '../../../engine/src/music/pattern.mts';
import { type Ev } from '../../../engine/src/music/vary.mts';
import { type Frac, floor } from '../../../engine/src/music/frac.mts';

export type Place = { az: number; dist: number; gain: number; el?: number };
export type Style = {
  room: Room;
  reverb: { room: number; damp: number; wet: number };
  tape: { drive: number; wow: number; flutter: number; cutoff: number; hissDb: number };
  tilt: { lowHz: number; lowDb: number; highHz: number; highDb: number };
};
export type Song = { pat: Pat<Ev>; bpm: number; beats: number; cycles: number; buses: Record<string, Place>; width: number; style: Style };

export const PORCH: Style = {
  room: { size: [6, 7, 2.8], listener: [3, 2.6, 1.5], absorb: 0.55, order: 2 },
  reverb: { room: 0.78, damp: 0.5, wet: 0.24 },
  tape: { drive: 1.15, wow: 0.5, flutter: 6, cutoff: 8500, hissDb: -56 },
  tilt: { lowHz: 200, lowDb: -3, highHz: 1500, highDb: 3 },
};
export const HOLLOW: Style = {
  room: { size: [14, 22, 9], listener: [7, 7, 1.7], absorb: 0.3, order: 2 },
  reverb: { room: 0.9, damp: 0.45, wet: 0.48 },
  tape: { drive: 1.1, wow: 0.45, flutter: 6.5, cutoff: 9000, hissDb: -58 },
  tilt: { lowHz: 220, lowDb: -5, highHz: 1200, highDb: 5 },
};
export const CHAPEL: Style = {
  room: { size: [9, 16, 7], listener: [4.5, 5, 1.6], absorb: 0.25, order: 2 },
  reverb: { room: 0.93, damp: 0.5, wet: 0.5 },
  tape: { drive: 1.05, wow: 0.35, flutter: 5, cutoff: 8000, hissDb: -60 },
  tilt: { lowHz: 200, lowDb: -4, highHz: 1400, highDb: 2 },
};
export const RADIO: Style = {
  room: { size: [5, 6, 2.6], listener: [2.5, 2.2, 1.3], absorb: 0.6, order: 2 },
  reverb: { room: 0.7, damp: 0.55, wet: 0.2 },
  tape: { drive: 1.3, wow: 0.6, flutter: 7, cutoff: 6500, hissDb: -50 },
  tilt: { lowHz: 240, lowDb: -4, highHz: 1800, highDb: 1 },
};

const lowpass = (rate: number, x: Float64Array, hz: number) => svf(rate, x, hz, 0.7);

export const VOICES: Record<string, Make> = {
  ...BAND,
  organ: (rate, f, dur, seed, v) => organ(rate, f, dur + (v.release ?? 0.5), seed, { tremor: v.tremor ?? 0.025 }),
  banjo: (rate, f, dur, seed, v) => pluck(rate, f, Math.max(0.5, dur * 2.2), seed, { bright: v.bright ?? 0.82, decay: 0.992, pick: 0.11 }),
  dulcimer: (rate, f, dur, seed, v) => lowpass(rate, pluck(rate, f, Math.max(1.2, dur * 3), seed, { bright: v.bright ?? 0.62, decay: 0.996, pick: 0.27 }), 5200),
  epiano: (rate, f, dur, _s, v) => lowpass(rate, fm(rate, f, Math.max(1.2, dur * 1.6), { ratio: 1, index: v.index ?? 1.6, indexDecay: 2.5, decay: 1.8, tine: 0.35 }), 3800),
  brush: (rate, _f, _d, seed, v) => lowpass(rate, snare(rate, seed, v.len ?? 0.14), 3200),
};

export function harmony(scale: readonly number[], root: number, degs: number[], center: number, sevenths = false) {
  let prev: number[] | null = null;
  return degs.map((d) => {
    const ch = voiceLead(prev, chord(scale, d, root + 12, sevenths), center);
    prev = ch;
    return { d, ch, bass: degree(scale, root - 12, d) };
  });
}

export const randomDegrees = (seed: number, bars: number) => progression(bars, rng(seed), { cadence: true });

export const barOf = (cycles: number) => (h: { b: Frac }) => ((floor(h.b) % cycles) + cycles) % cycles;

export function finish(rate: number, buses: Record<string, Float64Array>, places: Record<string, Place>, seed: number, width: number, S: Style, loop = true): Stereo {
  const n = Object.values(buses)[0]?.length ?? 1, x = stereo(n / rate, rate);
  for (const [k, s] of Object.entries(buses)) {
    const p = places[k] ?? { az: 0, dist: 4, gain: 0.3 };
    inRoom(x, s, 0, p.gain, S.room, spotIn(S.room, p.az, p.dist, p.el ?? 0), loop);
  }
  const y = tilt(reverb(tape(x, { ...S.tape, seed }), { ...S.reverb, wrap: loop }), { ...S.tilt, loop });
  for (let i = 0; i < n; i++) {
    const m = (y.L[i] + y.R[i]) / 2, d = (width * (y.L[i] - y.R[i])) / 2;
    y.L[i] = m + d;
    y.R[i] = m - d;
  }
  return y;
}

export function renderSong(song: Song, seed: number, rate = 48000): Stereo {
  const r = perform(song.pat, { voices: VOICES, from: 0, to: song.cycles, clock: steady(song.bpm, song.beats), rate, seed, wrap: true });
  return finish(rate, r.buses, song.buses, seed, song.width, song.style);
}
