export interface Loudness {
  ui: number;
  music: number;
}

const clamp = (v: number) => Math.round(Math.min(100, Math.max(0, Number.isFinite(v) ? v : 0)));

export const masterOf = (l: Loudness): number => Math.max(clamp(l.ui), clamp(l.music));

export const setMaster = (l: Loudness, to: number): Loudness => {
  const m = clamp(to);
  const top = masterOf(l);
  if (top === 0) return { ui: m, music: m };
  return {
    ui: clamp((clamp(l.ui) * m) / top),
    music: clamp((clamp(l.music) * m) / top),
  };
};

export const soundIsOn = (ui: { on: boolean; volume: number }, music: { on: boolean; volume: number }): boolean => (ui.on && ui.volume > 0) || (music.on && music.volume > 0);

export const SOUND_ON_VOLUME = 40;

export const turnUiOn = <T extends { on: boolean; volume: number }>(s: T): T => ({ ...s, on: true, volume: s.volume > 0 ? s.volume : SOUND_ON_VOLUME });
