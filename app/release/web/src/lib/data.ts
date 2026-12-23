import { useStrings, type Lang } from './i18n';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const site = path.resolve(process.cwd(), '..', 'site');
const read = (f: string) => fs.readFileSync(path.join(site, f), 'utf8');

export type FileFacts = { size?: number; sha256?: string; url?: string };
export type Release = { version: string | null; date: string; notes: string[]; assets?: Record<string, FileFacts> };
export type Module = { id: string; name: string; color: string; tagline: string; intro: string; sections: [string, string[]][] };

const cmp = (a: string, b: string) => {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
};

export function releases() {
  const json = JSON.parse(read('releases.json')) as { latest: string; count: number; releases: Release[] };
  let written: Record<string, string[]> = {};
  try { written = JSON.parse(read('release-notes.json')); } catch {}
  const byVersion = new Map<string, Release>();
  for (const r of json.releases) if (r.version) byVersion.set(r.version, { ...r, notes: written[r.version] || r.notes });
  const newer = Object.keys(written).filter((v) => cmp(v, json.latest) > 0 && !byVersion.has(v));
  for (const v of newer) byVersion.set(v, { version: v, date: '', notes: written[v] });
  const list = [...byVersion.values()].sort((a, b) => cmp(b.version!, a.version!));
  const dev = newer.length ? [] : json.releases.filter((r) => !r.version);
  return { latest: list[0]?.version || json.latest, count: json.count + newer.length, releases: [...dev, ...list] };
}

export function modules(lang: Lang = 'en') {
  const src = read('modules.js');
  const data = src.slice(0, src.lastIndexOf('\n(() => {'));
  const out = vm.runInNewContext(`${data}\n;({ MODULES, SHOTS })`) as { MODULES: Module[]; SHOTS: Record<string, [string, string]> };
  const strings = useStrings(lang)<Record<string, Pick<Module, 'name' | 'tagline' | 'intro' | 'sections'> & { caption: string }>>('modules');
  return out.MODULES.map((m) => {
    const local = strings[m.id];
    if (!local) throw Error(`Missing ${lang} screen ${m.id}`);
    return { ...m, ...local, shot: [out.SHOTS[m.id][0], local.caption] };
  });
}
