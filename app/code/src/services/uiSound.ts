import { localStore } from './localStore';
import { type LastPlayed, type SoundKind, mayPlay, soundKindOf } from './soundKinds';
import { activePack, packBuffer, playBuffer, preloadPack } from './soundPacks';
import { synthSound } from './soundSynth';
import { swapKind, swapStore } from './soundSwap';

export { mayPlay, SOUND_KINDS, type SoundKind } from './soundKinds';

export type UiSound = 'hover' | 'click' | 'danger' | 'open' | 'close' | 'subIn' | 'subOut';
export const UI_SOUNDS: UiSound[] = ['hover', 'click', 'danger', 'open', 'close', 'subIn', 'subOut'];

export interface UiSoundSettings {
  on: boolean;
  volume: number;
  hover: boolean;
  crash: boolean;
}

export const UI_SOUND_DEFAULT: UiSoundSettings = { on: false, volume: 40, hover: false, crash: false };

export const parseUiSound = (raw: string | null): UiSoundSettings => {
  try {
    const v = raw ? (JSON.parse(raw) as Partial<UiSoundSettings>) : {};
    const volume = typeof v.volume === 'number' && Number.isFinite(v.volume) ? Math.round(Math.min(100, Math.max(0, v.volume))) : UI_SOUND_DEFAULT.volume;
    return { on: v.on === true, volume, hover: v.hover === true, crash: v.crash === true };
  } catch {
    return { ...UI_SOUND_DEFAULT };
  }
};

export const uiSoundStore = localStore<UiSoundSettings>(
  'pz.uiSound',
  parseUiSound,
  (v) => v.on === UI_SOUND_DEFAULT.on && v.volume === UI_SOUND_DEFAULT.volume && v.hover === UI_SOUND_DEFAULT.hover && v.crash === UI_SOUND_DEFAULT.crash,
);

const last: LastPlayed = {};
let ctx: AudioContext | null = null;

const focused = () => typeof document !== 'undefined' && !document.hidden && (typeof document.hasFocus !== 'function' || document.hasFocus());

const keepAlive = (ac: AudioContext) => {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.frequency.value = 25;
  g.gain.value = 0.001;
  o.connect(g).connect(ac.destination);
  o.start();
};

const audio = (): AudioContext | null => {
  if (ctx) return ctx;
  const AC = typeof window !== 'undefined' ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
  if (!AC) return null;
  try {
    ctx = new AC();
    keepAlive(ctx);
    if (!uiSoundStore.get().on) void ctx.suspend();
    uiSoundStore.subscribe(() => {
      if (!uiSoundStore.get().on && ctx?.state === 'running') void ctx.suspend();
    });
  } catch {
    ctx = null;
  }
  return ctx;
};

export const OWN_SOUND_MAX_MS = 1500;

export const dataUrlBytes = (url: string): Uint8Array | null => {
  const comma = url.indexOf(',');
  if (!url.startsWith('data:') || comma < 0 || !url.slice(0, comma).endsWith(';base64')) return null;
  try {
    const bin = atob(url.slice(comma + 1));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
};

const own = new Map<UiSound, { url: string; name: string; buffer: AudioBuffer | null }>();
const ownListeners = new Set<() => void>();

export const ownSounds = (): Partial<Record<UiSound, string>> => Object.fromEntries([...own].map(([k, v]) => [k, v.name]));
export const onOwnSounds = (fn: () => void): (() => void) => {
  ownListeners.add(fn);
  return () => void ownListeners.delete(fn);
};

const decode = (kind: UiSound) => {
  const entry = own.get(kind);
  const ac = audio();
  const bytes = entry ? dataUrlBytes(entry.url) : null;
  if (!entry || !ac || !bytes) return;
  void ac
    .decodeAudioData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
    .then((buffer) => {
      if (own.get(kind) === entry) entry.buffer = buffer;
    })
    .catch(() => {
      if (own.get(kind) === entry) own.delete(kind);
    });
};

export const setOwnSounds = (list: { kind: string; name: string; data_url: string }[]): void => {
  const next = new Map<UiSound, { url: string; name: string }>();
  for (const s of list) if ((UI_SOUNDS as string[]).includes(s.kind) && s.data_url) next.set(s.kind as UiSound, { url: s.data_url, name: s.name });
  for (const k of [...own.keys()]) if (!next.has(k)) own.delete(k);
  for (const [k, v] of next) {
    if (own.get(k)?.url === v.url) continue;
    own.set(k, { ...v, buffer: null });
    decode(k);
  }
  for (const fn of ownListeners) fn();
};

const ownFor = (kind: SoundKind) => {
  const key = UI_SOUNDS.find((u) => soundKindOf(u) === kind);
  return key ? own.get(key) : undefined;
};

const kitSounds = new Map<SoundKind, { url: string; buffer: AudioBuffer | null; asked: boolean }>();
export const setKitSounds = (list: { kind: string; url: string }[]): void => {
  const next = new Map<SoundKind, string>();
  for (const s of list) {
    const kind = soundKindOf(s.kind);
    if (kind && s.url) next.set(kind, s.url);
  }
  for (const k of [...kitSounds.keys()]) if (next.get(k) !== kitSounds.get(k)?.url) kitSounds.delete(k);
  for (const [k, url] of next) if (!kitSounds.has(k)) kitSounds.set(k, { url, buffer: null, asked: false });
};
const kitBuffer = (kind: SoundKind): AudioBuffer | null => {
  const entry = kitSounds.get(kind);
  if (!entry) return null;
  if (!entry.asked) {
    entry.asked = true;
    const ac = audio();
    if (ac) {
      void fetch(entry.url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((bytes) => ac.decodeAudioData(bytes))
        .then((buffer) => {
          if (kitSounds.get(kind) === entry) entry.buffer = buffer;
        })
        .catch(() => {
          if (kitSounds.get(kind) === entry) kitSounds.delete(kind);
        });
    }
  }
  return entry.buffer;
};

let ownAsked = false;
export const reloadOwnSounds = async (): Promise<void> => {
  ownAsked = true;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    setOwnSounds(await invoke<{ kind: string; name: string; data_url: string }[]>('ui_sounds_cmd'));
  } catch {
    return;
  }
};
const askOwnOnce = () => {
  if (!ownAsked) void reloadOwnSounds();
};

const PACK_MAX_SECONDS = 3;
let hoverVoice: GainNode | null = null;

const source = (ac: AudioContext, kind: SoundKind): { buffer: AudioBuffer | null; max: number } => {
  const mine = ownFor(kind);
  if (mine) return { buffer: mine.buffer, max: OWN_SOUND_MAX_MS / 1000 };
  const kit = kitBuffer(kind);
  if (kit) return { buffer: kit, max: OWN_SOUND_MAX_MS / 1000 };
  return { buffer: packBuffer(ac, activePack(), kind), max: PACK_MAX_SECONDS };
};

const master = (ac: AudioContext, volume: number, file: boolean) => {
  const g = ac.createGain();
  g.gain.value = (volume / 100) ** 2 * (file ? 0.6 : 0.18);
  g.connect(ac.destination);
  return g;
};

const emit = (kind: SoundKind, volume: number, ring = false) => {
  const ac = audio();
  if (!ac) return;
  try {
    if (ac.state === 'suspended') void ac.resume();
    const { buffer, max } = source(ac, kind);
    const out = master(ac, volume, !!buffer);
    const soften = ring && !ownFor(kind);
    if (soften) {
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3100, ac.currentTime);
      filter.frequency.exponentialRampToValueAtTime(1200, ac.currentTime + 0.16);
      filter.Q.value = 0.45;
      out.gain.value *= kind === 'close' ? 0.42 : 0.65;
      out.disconnect();
      out.connect(filter).connect(ac.destination);
    }
    if (kind === 'hover') {
      hoverVoice?.gain.setTargetAtTime(0, ac.currentTime, 0.002);
      hoverVoice = out;
    }
    const at = ac.currentTime + 0.005;
    const ms = buffer ? playBuffer(ac, out, at, buffer, soften ? Math.min(max, 0.2) : max).seconds * 1000 + 100 : 1500;
    if (!buffer) synthSound(kind, ac, out, at);
    window.setTimeout(() => out.disconnect(), ms);
  } catch {
    return;
  }
};

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

const FROM_BEHIND: SoundKind[] = ['game-start', 'game-closed', 'game-crashed', 'download-done'];

const allowed = (kind: SoundKind, s: UiSoundSettings) =>
  s.on && s.volume > 0 && (focused() || FROM_BEHIND.includes(kind)) && (kind !== 'hover' || s.hover) && (kind !== 'game-crashed' || s.crash);

export const playUi = (kind: SoundKind | UiSound, ring = false): void => {
  const named = soundKindOf(kind);
  const k = named && swapKind(named, swapStore.get());
  const s = uiSoundStore.get();
  if (!k || !allowed(k, s)) return;
  askOwnOnce();
  const t = now();
  if (!mayPlay(k, t, last)) return;
  last[k] = t;
  last.any = t;
  emit(k, s.volume, ring);
};

export const tryUiSound = (kind: SoundKind | UiSound, volume: number): void => {
  const k = soundKindOf(kind);
  askOwnOnce();
  if (k && volume > 0) emit(k, volume);
};

export const warmUiSounds = (): void => {
  const ac = uiSoundStore.get().on ? audio() : null;
  if (ac) preloadPack(ac, activePack());
};

const loops = new Map<SoundKind, (fadeMs: number) => void>();

export const startUiLoop = (kind: SoundKind): void => {
  const s = uiSoundStore.get();
  if (loops.has(kind) || !allowed(kind, s)) return;
  const ac = audio();
  if (!ac) return;
  try {
    if (ac.state === 'suspended') void ac.resume();
    const { buffer } = source(ac, kind);
    if (!buffer) return;
    const out = master(ac, s.volume, true);
    const { stop } = playBuffer(ac, out, ac.currentTime + 0.005, buffer, Infinity, true);
    loops.set(kind, (fadeMs) => {
      stop(fadeMs);
      window.setTimeout(() => out.disconnect(), fadeMs + 100);
    });
  } catch {
    return;
  }
};

export const stopUiLoop = (kind: SoundKind, fadeMs = 30): void => {
  const stop = loops.get(kind);
  loops.delete(kind);
  stop?.(fadeMs);
};
