import { convertFileSrc } from '@tauri-apps/api/core';
import { localStore } from './localStore';
import { startupFilmStore } from './startupFilm';
import { uiSoundStore } from './uiSound';

export type Intro = { video:string; audio:string; muted:boolean; volume:number };
export const legacyIntro: Intro = { video:'legacy', audio:'legacy', muted:true, volume:35 };
export function parseIntro(raw:string|null):Intro {
  const sound = uiSoundStore.get();
  const legacy = !startupFilmStore.get();
  let v: Partial<Intro> = {};
  try { v = JSON.parse(raw || '{}') || {}; } catch { v = {}; }
  const audio = typeof v.audio === 'string' ? v.audio : legacy ? legacyIntro.audio : 'run';
  return {
    video: typeof v.video === 'string' ? v.video : legacy ? legacyIntro.video : 'run',
    audio,
    muted: typeof v.muted === 'boolean' ? v.muted : audio === 'legacy' || !sound.on || sound.volume === 0,
    volume: typeof v.volume === 'number' ? Math.min(100,Math.max(0,v.volume)) : sound.volume || 35,
  };
}
export const introStore = localStore<Intro>('pz.intro.media',parseIntro,()=>false);
export const updateIntro = (v:Partial<Intro>) => introStore.set({...introStore.get(),...v});
export function introSrc(kind:'video'|'audio', name:string) {
  if(name==='legacy') return undefined;
  if(name==='run' || name==='studio') return '/splash/'+(kind==='audio'? name+'.ogg':name==='studio'?'studio.webm':'splash.webm');
  return /^[\w-]+\.(webm|mp4|mp3|wav|ogg)$/.test(name) ? convertFileSrc(name,'studiointro') : undefined;
}
