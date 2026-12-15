import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bakePacks, packFiles } from '../../engine/src/sound/packs.mts';
import { encodeOpus } from '../../engine/src/tools/ogg-edge.mts';
import { STINGERS, STINGER_REL, type Timbre, stinger } from '../../engine/src/music/stingers.mts';
import { master } from '../../engine/src/music/mix.mts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'sounds');

const started = Date.now();
const baked = bakePacks();
const files = packFiles(baked);
const timbre = (pack: string): Timbre => (pack === 'glass' || pack === 'survival' ? pack : 'classic');
const stingers = Object.keys(baked.packs).flatMap((pack) =>
  STINGERS.map((kind, i) => ({ pack, kind, x: master(stinger(kind, timbre(pack), 1 + 17 * i, 48000), { lufs: baked.ref + STINGER_REL[kind], by: 'momentary', seed: 1 + i }) })),
);
let ogg: Record<string, Uint8Array> | null = null;
try {
  const enc = await encodeOpus(stingers.map((s) => ({ rate: s.x.rate, ch: [s.x.L, s.x.R], comments: [`TITLE=${s.kind}`] })));
  ogg = Object.fromEntries(stingers.map((s, i) => [`${s.pack}/${s.kind}.ogg`, enc[i].ogg]));
} catch (e) {
  console.log(`[sounds] Edge could not encode the stingers, kept as WAV: ${String(e)}`);
}
const isStinger = (file: string) => /^stinger-[a-z-]+\.wav$/.test(file);

fs.rmSync(OUT, { recursive: true, force: true });
const sizes: Record<string, number> = {};
const put = (pack: string, file: string, data: Uint8Array) => {
  fs.mkdirSync(path.join(OUT, pack), { recursive: true });
  fs.writeFileSync(path.join(OUT, pack, file), data);
  sizes[pack] = (sizes[pack] ?? 0) + data.length;
};
for (const [name, bytes] of Object.entries(files)) {
  const rel = name.replace(/^sounds\//, '');
  const [pack, file] = rel.split('/');
  if (/^[a-z-]+\.[a-z]+\.wav$/.test(file) || (ogg && isStinger(file))) continue;
  let data = bytes;
  if (file === 'pack.json') {
    const m = JSON.parse(new TextDecoder().decode(bytes));
    for (const [kind, k] of Object.entries(m.kinds) as [string, { variants?: unknown; default?: unknown; files: string[] }][]) {
      delete k.variants;
      delete k.default;
      if (ogg && kind.startsWith('stinger-')) k.files = [`${kind}.ogg`];
    }
    data = new TextEncoder().encode(JSON.stringify(m, null, 1) + '\n');
  }
  put(pack, file, data);
}
for (const [rel, data] of Object.entries(ogg ?? {})) {
  const [pack, file] = rel.split('/');
  put(pack, file, data);
}
const kb = (n: number) => `${Math.round(n / 1024)} KB`;
for (const [p, n] of Object.entries(sizes)) console.log(`[sounds] ${p}: ${kb(n)}`);
console.log(`[sounds] total ${kb(Object.values(sizes).reduce((a, b) => a + b, 0))} in ${Date.now() - started} ms`);
