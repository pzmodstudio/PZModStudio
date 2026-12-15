import { localStore } from './localStore';
import { MUSIC_DEFAULT, type MusicSettings, type MusicTrack, currentTrack, loopWindow, musicGain, musicWanted, parseMusic, parseMusicSettings, stepTrack } from './musicPick';

export const musicStore = localStore<MusicSettings>(
  'pz.music',
  parseMusicSettings,
  (v) => v.on === MUSIC_DEFAULT.on && v.volume === MUSIC_DEFAULT.volume && v.track === MUSIC_DEFAULT.track,
);

const FADE_IN_S = 2.5;
const FADE_OUT_S = 1.2;

const base = () => {
  const b = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  return b.endsWith('/') ? b : `${b}/`;
};
const musicUrl = (file: string) => `${base()}music/${file}`;

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let voice: { src: AudioBufferSourceNode; gain: GainNode; id: string } | null = null;
let tracks: Promise<MusicTrack[]> | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();
let token = 0;
let quiet: number | undefined;

const front = () => typeof document !== 'undefined' && !document.hidden && (typeof document.hasFocus !== 'function' || document.hasFocus());
const game = () => (typeof document === 'undefined' ? null : document.documentElement.getAttribute('data-game'));

const audio = (): AudioContext | null => {
  if (ctx) return ctx;
  const AC = typeof window !== 'undefined' ? window.AudioContext : undefined;
  if (!AC) return null;
  try {
    ctx = new AC();
    out = ctx.createGain();
    out.connect(ctx.destination);
  } catch {
    ctx = null;
  }
  return ctx;
};

export const loadMusicTracks = (): Promise<MusicTrack[]> =>
  (tracks ??= fetch(musicUrl('music.json'))
    .then((r) => (r.ok ? r.json() : null))
    .then(parseMusic)
    .catch(() => []));

const loadBuffer = (ac: AudioContext, file: string) => {
  const url = musicUrl(file);
  let p = buffers.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((bytes) => ac.decodeAudioData(bytes))
      .catch(() => null);
    buffers.set(url, p);
  }
  return p;
};

const fadeOut = () => {
  const v = voice;
  voice = null;
  if (!v || !ctx) return;
  const now = ctx.currentTime;
  try {
    v.gain.gain.cancelScheduledValues(now);
    v.gain.gain.setValueAtTime(v.gain.gain.value, now);
    v.gain.gain.linearRampToValueAtTime(0.0001, now + FADE_OUT_S);
    v.src.stop(now + FADE_OUT_S + 0.05);
  } catch {
    return;
  }
  const ac = ctx;
  window.clearTimeout(quiet);
  quiet = window.setTimeout(() => !voice && ac.state === 'running' && void ac.suspend(), (FADE_OUT_S + 0.3) * 1000);
};

const start = async (volume: number) => {
  const ac = audio();
  if (!ac || !out) return;
  window.clearTimeout(quiet);
  if (ac.state === 'suspended') void ac.resume().catch(() => undefined);
  out.gain.setTargetAtTime(musicGain(volume), ac.currentTime, 0.1);
  const list = await loadMusicTracks();
  const track = currentTrack(list, musicStore.get().track);
  if (!track || voice?.id === track.id) return;
  const mine = ++token;
  const buffer = await loadBuffer(ac, track.file);
  const now = musicStore.get();
  if (mine !== token || !buffer || currentTrack(list, now.track)?.id !== track.id || !musicWanted(now, front(), game())) return;
  if (voice) fadeOut();
  const src = ac.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const w = loopWindow(buffer.duration, track.seconds);
  src.loopStart = w.start;
  src.loopEnd = w.end;
  const gain = ac.createGain();
  const at = ac.currentTime;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(1, at + FADE_IN_S);
  src.connect(gain).connect(out);
  src.start(at);
  voice = { src, gain, id: track.id };
};

export const stepMusic = async (step: 1 | -1): Promise<void> => {
  const id = stepTrack(await loadMusicTracks(), musicStore.get().track, step);
  if (id) musicStore.set({ ...musicStore.get(), track: id });
};

export const toggleMusic = (): void => {
  const s = musicStore.get();
  musicStore.set(s.on ? { ...s, on: false } : { ...s, on: true, volume: s.volume > 0 ? s.volume : MUSIC_DEFAULT.volume });
};

export const updateMusic = (): void => {
  const s = musicStore.get();
  if (musicWanted(s, front(), game())) void start(s.volume);
  else {
    token++;
    fadeOut();
  }
};

let installed = false;

export const installMusic = (): void => {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  musicStore.subscribe(updateMusic);
  window.addEventListener('focus', updateMusic);
  window.addEventListener('blur', updateMusic);
  document.addEventListener('visibilitychange', updateMusic);
  document.addEventListener('pointerdown', () => ctx?.state === 'suspended' && updateMusic(), true);
  new MutationObserver(updateMusic).observe(document.documentElement, { attributes: true, attributeFilter: ['data-game'] });
  updateMusic();
};
