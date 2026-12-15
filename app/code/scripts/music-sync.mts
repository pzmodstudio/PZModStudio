import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bakePacks } from '../../engine/src/sound/packs.mts';
import { toStereoWAV } from '../../engine/src/music/core.mts';
import { encodeOpus } from '../../engine/src/tools/ogg-edge.mts';
import { STUDIO_TRACKS, type Rendered, manifest, renderStudioTrack, stats } from './music/album.mts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'music');
const BITRATE = 64000;
const args = process.argv.slice(2);
const wavDir = args.find((a) => a.startsWith('--wav='))?.slice(6);
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');

const started = Date.now();
const { ref } = bakePacks({ stingers: false });
const rendered: Rendered[] = STUDIO_TRACKS.filter((t) => !only || only.includes(t.id)).map((track) => {
  const t0 = Date.now(), r = { track, x: renderStudioTrack(track, ref) };
  console.log(`[music] ${track.id} rendered in ${Date.now() - t0} ms ${JSON.stringify(stats(r))}`);
  return r;
});

if (wavDir) {
  fs.mkdirSync(wavDir, { recursive: true });
  for (const r of rendered) fs.writeFileSync(path.join(wavDir, `${r.track.id}.wav`), toStereoWAV(r.x));
  console.log(`[music] WAVs in ${wavDir} (nothing written to public/music)`);
  process.exit(0);
}

const enc = await encodeOpus(
  rendered.map((r) => ({ rate: r.x.rate, ch: [r.x.L, r.x.R], loop: true, comments: [`TITLE=${r.track.name}`] })),
  { bitrate: BITRATE },
);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const bytes: Record<string, number> = {};
rendered.forEach((r, i) => {
  fs.writeFileSync(path.join(OUT, `${r.track.id}.ogg`), enc[i].ogg);
  bytes[r.track.id] = enc[i].ogg.length;
});
fs.writeFileSync(path.join(OUT, 'music.json'), JSON.stringify(manifest(rendered, ref, bytes), null, 1) + '\n');
const kb = (n: number) => `${Math.round(n / 1024)} KB`;
for (const r of rendered) console.log(`[music] ${r.track.id}: ${kb(bytes[r.track.id])}`);
console.log(`[music] total ${kb(Object.values(bytes).reduce((a, b) => a + b, 0))} in ${Date.now() - started} ms`);
