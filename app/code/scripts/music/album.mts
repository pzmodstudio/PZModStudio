import { type Stereo } from '../../../engine/src/music/core.mts';
import { type Mastered, master, measureStereo } from '../../../engine/src/music/mix.mts';
import { TRACKS as ENGINE, renderTrack } from '../../../engine/src/music/album.mts';
import { seamJump } from '../../../engine/src/sound/loop.mts';
import { type Song, renderSong } from './style.mts';
import { porchLight, creekHollow, longRoad } from './day.mts';
import { lastBroadcast, lampWindow, chapelDusk } from './night.mts';

export type StudioTrack = { id: string; name: string; for: string[]; rel: number; song?: (seed: number) => Song };

const NAMES: Record<string, string> = {
  'wasteland-dawn': 'Grey Morning',
  'wasteland-ruins': 'Empty Main Street',
  'wasteland-ashes': 'Ashes on the Wind',
};

export const STUDIO_TRACKS: StudioTrack[] = [
  { id: 'porch-light', name: 'Porch Light', for: ['menu', 'idle'], rel: -2.75, song: porchLight },
  ...ENGINE.map((t) => ({ id: t.id, name: NAMES[t.id] ?? t.id, for: t.for, rel: t.rel })),
  { id: 'creek-hollow', name: 'Creek Hollow', for: ['menu', 'idle'], rel: -2.75, song: creekHollow },
  { id: 'last-broadcast', name: 'Last Broadcast', for: ['menu', 'idle'], rel: -3.25, song: lastBroadcast },
  { id: 'lamp-in-the-window', name: 'Lamp in the Window', for: ['background', 'idle'], rel: -3.75, song: lampWindow },
  { id: 'the-long-road', name: 'The Long Road', for: ['menu', 'idle'], rel: -2.75, song: longRoad },
  { id: 'chapel-at-dusk', name: 'Chapel at Dusk', for: ['background', 'idle'], rel: -3.75, song: chapelDusk },
];

export type Rendered = { track: StudioTrack; x: Mastered };

export function renderStudioTrack(t: StudioTrack, ref: number, seed = 1, rate = 48000): Mastered {
  if (!t.song) return renderTrack(t.id, ref, seed, rate);
  const k = STUDIO_TRACKS.indexOf(t), x: Stereo = renderSong(t.song(seed + 211 * k), seed + k, rate);
  return master(x, { lufs: ref + t.rel, loop: true, seed: seed + k });
}

const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

export function stats(r: Rendered) {
  const m = measureStereo(r.x), wrap = Math.max(seamJump({ rate: r.x.rate, s: r.x.L }), seamJump({ rate: r.x.rate, s: r.x.R }));
  return { id: r.track.id, seconds: round(r.x.L.length / r.x.rate, 3), lufs: round(m.integrated), truePeakDb: round(m.truePeakDb), seam: round(wrap) };
}

export function manifest(rendered: Rendered[], ref: number, bytes: Record<string, number>) {
  return {
    format: 2,
    sampleRate: 48000,
    codec: 'opus',
    referenceLufs: round(ref),
    tracks: rendered.map((r) => ({
      id: r.track.id,
      name: r.track.name,
      file: `${r.track.id}.ogg`,
      channels: 2,
      loop: true,
      seconds: round(r.x.L.length / r.x.rate, 3),
      lu: round(measureStereo(r.x).integrated - ref, 1),
      for: r.track.for,
      bytes: bytes[r.track.id],
    })),
  };
}
