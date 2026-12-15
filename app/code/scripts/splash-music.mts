import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hissLoop, windLoop } from '../../engine/src/film/camp-sounds.mts';
import { bed, sum, wide, measureMix, type Stereo } from '../../engine/src/film/mixdown.mts';
import { encodeWAV } from '../../engine/src/sound/wav.mts';
import { splashBed, splashScore } from './music/splash.mts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'public', 'splash');
const SR = 48000, SECONDS = 14, RAIN_STOPS = 12.5, SEED = 7;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pz-splash-music-'));

const rise = (t: number, a: number, b: number) => (t <= a ? 0 : t >= b ? 1 : Math.sin(((t - a) / (b - a)) * (Math.PI / 2)) ** 2);

function rain(n: number): Stereo {
  const T = 6;
  return sum(wide(n, hissLoop(T, SEED + 1), hissLoop(T, SEED + 2), 0.5), wide(n, windLoop(T * 2, SEED + 3), windLoop(T * 2, SEED + 4), 0.3), bed(n, hissLoop(T, SEED + 5), { gain: 0.2 }));
}

function mix() {
  const score = splashScore(SECONDS), loop = splashBed(8), N = score.L.length, B = loop.L.length;
  const L = new Float32Array(N), R = new Float32Array(N), out = SECONDS - 2.5, inn = SECONDS - 5;
  for (let i = 0; i < N; i++) {
    const t = i / SR, gs = 1 - rise(t, out, SECONDS), gb = rise(t, inn, SECONDS), b = (((i - N) % B) + B) % B;
    L[i] = score.L[i] * gs + loop.L[b] * gb;
    R[i] = score.R[i] * gs + loop.R[b] * gb;
  }
  const amb = rain(N), span = Math.round((RAIN_STOPS + 0.5) * SR), fd = 2 * SR;
  for (let i = 0; i < span; i++) {
    const e = 0.35 * Math.min(1, rise(i, 0, fd), rise(span - 1 - i, 0, fd));
    L[i] += amb[0][i] * e;
    R[i] += amb[1][i] * e;
  }
  const m = measureMix([L, R]);
  let db = -22 - m.lufs;
  if (m.truePeakDb + db > -2) db = -2 - m.truePeakDb;
  const g = 10 ** (db / 20), scale = (x: ArrayLike<number>) => Float32Array.from(x, (v) => v * g);
  return { splash: [scale(L), scale(R)] as Stereo, loop: [scale(loop.L), scale(loop.R)] as Stereo, gainDb: db };
}

function mux(film: string, wav: string) {
  const src = path.join(DIR, film), out = path.join(tmp, film);
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', src, '-i', wav, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'libopus', '-b:a', '96000', '-ar', '48000', out], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr || r.error}`);
  fs.copyFileSync(out, src);
}

const m = mix();
const sw = path.join(tmp, 'splash.wav'), lw = path.join(tmp, 'splash-loop.wav');
fs.writeFileSync(sw, encodeWAV(m.splash, SR));
fs.writeFileSync(lw, encodeWAV(m.loop, SR));
mux('splash.webm', sw);
mux('splash-loop.webm', lw);
const cuesFile = path.join(DIR, 'splash.json'), cues = JSON.parse(fs.readFileSync(cuesFile, 'utf8'));
const size = (f: string) => fs.statSync(path.join(DIR, f)).size;
cues.files = { 'splash.webm': size('splash.webm'), 'splash-loop.webm': size('splash-loop.webm'), total: size('splash.webm') + size('splash-loop.webm') };
fs.writeFileSync(cuesFile, JSON.stringify(cues, null, 1));
console.log(JSON.stringify({ gainDb: Math.round(m.gainDb * 100) / 100, splash: measureMix(m.splash), loop: measureMix(m.loop), wavs: tmp }, null, 1));
