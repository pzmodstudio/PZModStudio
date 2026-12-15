import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { frame } from '../../engine/src/film/film.mts';
import { filmWAV } from '../../engine/src/film/master.mts';
import { SPLASH } from '../../engine/src/film/splash.mts';
import { encodePNG } from '../../engine/src/render/png.mts';
import { cues, splashSeams } from '../../engine/src/tools/splash-check.mts';
import { encodeVP9, SPLASH_VP9 } from '../../engine/src/tools/splash-encode.mts';
import { decodedSeams } from '../../engine/src/tools/splash-quality.mts';
import { findTools } from '../../engine/src/tools/verify.mts';
import { cachedFilmPlate } from '../../engine/kits/survival/film/plate.mts';
import { studioFilms } from '../../engine/kits/survival/film/splash.mts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2), opt = (k: string, d: string) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const size = +opt('plate', String(SPLASH.plate)), stills = args.includes('--stills');
const out = path.resolve(ROOT, opt('out', 'public/splash')), dev = path.resolve(ROOT, opt('dev', '../engine/out/splash'));

const t0 = performance.now(), plate = await cachedFilmPlate({ seed: SPLASH.seed, size }, path.join(ROOT, '..', 'engine', 'out', 'plates'));
const { splash, loop } = studioFilms(plate), ms: Record<string, number> = { plateMs: Math.round(performance.now() - t0) };
fs.mkdirSync(dev, { recursive: true });
for (const k of [60, 150, 230, splash.len - 1]) fs.writeFileSync(path.join(dev, `frame-${k}.png`), encodePNG(splash.w, splash.h, frame(splash, k)));
if (stills) { console.log(JSON.stringify({ dev, ...ms })); process.exit(0); }

const tools = findTools();
if (!tools) throw new Error('ffmpeg and ffprobe are needed (PATH or FFMPEG/FFPROBE)');
fs.mkdirSync(out, { recursive: true });
const ws = path.join(dev, 'splash.wav'), wl = path.join(dev, 'splash-loop.wav'), fa = path.join(out, 'splash.webm'), fb = path.join(out, 'splash-loop.webm');
fs.writeFileSync(ws, filmWAV(splash));
fs.writeFileSync(wl, filmWAV(loop));
ms.encodeMs = (await encodeVP9(tools, splash, ws, fa, SPLASH_VP9)) + (await encodeVP9(tools, loop, wl, fb, SPLASH_VP9));
const files = { 'splash.webm': fs.statSync(fa).size, 'splash-loop.webm': fs.statSync(fb).size, total: fs.statSync(fa).size + fs.statSync(fb).size };
const { curve, ...quality } = await decodedSeams(tools, splash, loop, fa, fb, dev);
fs.writeFileSync(path.join(out, 'splash.json'), JSON.stringify(cues(splash, 'splash-loop.webm', { files }), null, 1));
console.log(JSON.stringify({ out, files, seams: splashSeams(splash, loop), quality, ...ms }, null, 1));
