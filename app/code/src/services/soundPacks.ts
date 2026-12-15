import { type PackKind, type PackName, type SoundKind, packFor, parsePack, pickTake } from './soundKinds';

const base = () => {
  const b = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  return b.endsWith('/') ? b : `${b}/`;
};
export const packUrl = (pack: PackName, file: string) => `${base()}sounds/${pack}/${file}`;

export const activePack = (): PackName => {
  if (typeof document === 'undefined') return 'classic';
  const root = document.documentElement;
  return packFor(root.getAttribute('data-theme'), root.getAttribute('data-kit'));
};

const manifests = new Map<PackName, Partial<Record<SoundKind, PackKind>> | null>();
const buffers = new Map<string, AudioBuffer>();
const asked = new Set<string>();
const lastTake = new Map<string, number>();

const loadFile = (ac: AudioContext, url: string) => {
  if (asked.has(url)) return;
  asked.add(url);
  void fetch(url)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((bytes) => ac.decodeAudioData(bytes))
    .then((buffer) => void buffers.set(url, buffer))
    .catch(() => undefined);
};

export const preloadPack = (ac: AudioContext, pack: PackName): void => {
  if (manifests.has(pack)) return;
  manifests.set(pack, null);
  void fetch(packUrl(pack, 'pack.json'))
    .then((r) => (r.ok ? r.json() : null))
    .then((raw) => {
      const kinds = parsePack(raw);
      manifests.set(pack, kinds);
      for (const k of Object.values(kinds)) for (const f of k?.files ?? []) loadFile(ac, packUrl(pack, f));
    })
    .catch(() => undefined);
};

export const packBuffer = (ac: AudioContext, pack: PackName, kind: SoundKind): AudioBuffer | null => {
  preloadPack(ac, pack);
  const files = manifests.get(pack)?.[kind]?.files ?? [];
  const ready = files.map((f) => buffers.get(packUrl(pack, f)) ?? null);
  if (!ready.some(Boolean)) return null;
  const key = `${pack}/${kind}`;
  let take = pickTake(files.length, lastTake.get(key), Math.random());
  if (!ready[take]) take = ready.findIndex(Boolean);
  lastTake.set(key, take);
  return ready[take];
};

export const playBuffer = (ac: AudioContext, out: AudioNode, at: number, buffer: AudioBuffer, maxSeconds: number, loop = false) => {
  const src = ac.createBufferSource();
  src.buffer = buffer;
  src.loop = loop;
  const g = ac.createGain();
  const end = loop ? Infinity : Math.min(buffer.duration, maxSeconds);
  g.gain.setValueAtTime(1, at);
  if (!loop) {
    g.gain.setValueAtTime(1, at + Math.max(0, end - 0.05));
    g.gain.linearRampToValueAtTime(0.0001, at + end);
  }
  src.connect(g).connect(out);
  src.start(at);
  if (!loop) src.stop(at + end + 0.02);
  const stop = (fadeMs: number) => {
    const now = ac.currentTime;
    try {
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(0.0001, now + fadeMs / 1000);
      src.stop(now + fadeMs / 1000 + 0.02);
    } catch {
      return;
    }
  };
  return { seconds: end, stop };
};
