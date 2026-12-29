import { Play, Pause } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useTranslation } from 'react-i18next';
import { introStore, introSrc, legacyIntro, updateIntro } from '../../services/intro';

type Kind = 'audio'|'video';
type Library = { folder:string; files:string[]; selected:string|null };
const library = (kind?:Kind) => invoke<Library>('intro_library_cmd',{import:kind??null});

const clock = (seconds:number) => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2,'0');

export function IntroPreview({ kind, src, muted, volume, onError }: {
  kind:Kind; src:string; muted:boolean; volume:number; onError:()=>void;
}) {
  const { t } = useTranslation();
  const media = useRef<HTMLMediaElement | null>(null);
  const [playing,setPlaying] = useState(false);
  const [position,setPosition] = useState(0);
  const [duration,setDuration] = useState(0);
  const video = kind === 'video';
  useEffect(() => {
    if (media.current) media.current.volume = Math.min(1,Math.max(0,volume / 100));
  },[volume]);
  const props = {
    src, muted:video || muted, preload:'metadata' as const, onError,
    ref: (element:HTMLMediaElement | null) => { media.current=element; },
    onPlay:()=>setPlaying(true),
    onPause:()=>setPlaying(false),
    onEnded:()=>setPlaying(false),
    onTimeUpdate:()=>setPosition(media.current?.currentTime ?? 0),
    onDurationChange:()=>{
      const n=media.current?.duration;
      setDuration(n && Number.isFinite(n) ? n : 0);
    },
  };
  const toggle = () => {
    const el=media.current;
    if (!el) return;
    if (el.paused) void el.play().catch(err => {
      if (err?.name !== 'AbortError' && media.current === el) onError();
    });
    else el.pause();
  };
  const action = t(playing?'music.pause':'music.play') + ' · ' + t('introMedia.'+kind);
  return <div className="max-w-md space-y-1">
    {video ? <video {...props} className="max-h-40 max-w-full" onClick={toggle}/> : <audio {...props}/>}
    <div className="flex items-center gap-2">
      <button type="button" data-tone="neutral" className="pz-btn pz-pill-s p-2" title={action} aria-label={action} onClick={toggle}>
        {playing ? <Pause size={15}/> : <Play size={15}/>}
      </button>
      <input type="range" min={0} max={duration} step={0.1} value={Math.min(position,duration)}
        disabled={!duration} aria-label={t('introMedia.'+kind)} aria-valuetext={clock(position)+' / '+clock(duration)}
        className="flex-1 min-w-0 accent-slate-400"
        onChange={e=>{
          if (media.current) media.current.currentTime = +e.currentTarget.value;
          setPosition(+e.currentTarget.value);
        }}/>
      <span className="text-xs tabular-nums">{clock(position)} / {clock(duration)}</span>
    </div>
  </div>;
}

export function IntroCard(){
  const { t } = useTranslation();
  const settings = introStore.use();
  const [items,setItems] = useState<Library>();
  const [error,setError] = useState(false);
  const [busy,setBusy] = useState(false);
  useEffect(()=>{ void library().then(setItems,()=>setError(true)); },[]);
  const choose = (kind:Kind,value:string) => {
    setError(false);
    updateIntro(kind==='video'?{video:value}:{audio:value,muted:value==='legacy',volume:settings.volume||35});
  };
  async function add(kind:Kind){
    setBusy(true);
    setError(false);
    try {
      const data = await library(kind);
      setItems(data);
      if (data.selected) choose(kind,data.selected);
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  return <section className="pz-panel p-4 space-y-3 text-sm" data-part="intro-media">
    <h3 className="font-bold">{t('appearance.startupFilm')}</h3>
    <p className="text-ink-3">{t('introMedia.help')}</p>
    <p className="text-xs break-all select-text">{items?.folder}</p>
    <div className="pz-grid">
      {(['video','audio'] as const).map(kind=>{
        const selected=settings[kind];
        const files=items?.files.filter(name=>kind==='video'?/\.(mp4|webm)$/.test(name):/\.(mp3|ogg|wav)$/.test(name))??[];
        const choices=['legacy','studio','run',...files];
        const src=introSrc(kind,selected);
        return <div key={kind} className="pz-half min-w-0 space-y-3">
          <div className="flex flex-wrap gap-2 items-center">
            <label htmlFor={'intro-'+kind}>{t('introMedia.'+kind)}</label>
            <select className="bg-surface text-ink max-w-full p-1" id={'intro-'+kind} value={selected} onChange={e=>choose(kind,e.target.value)}>
              {!choices.includes(selected) && <option disabled value={selected}>{selected}</option>}
              {choices.map((n,i)=><option key={n} value={n}>{i<3?t('introMedia.'+(i===0?kind+'Legacy':n)):n}</option>)}
            </select>
            <button type="button" data-tone="go" className="pz-btn" disabled={busy} onClick={()=>void add(kind)}>{t('introMedia.add')} · {kind==='video'?'MP4 / WebM':'MP3 / OGG / WAV'}</button>
          </div>
          {src && <IntroPreview key={src} kind={kind} src={src} muted={settings.muted} volume={settings.volume} onError={()=>setError(true)}/>}
          {kind==='audio' && <div className="pz-actions flex items-center gap-3 flex-wrap">
            <label>{t('introMedia.volume')} <input disabled={settings.audio==='legacy'} type="range" className="accent-blue-500" min="0" max="100" value={settings.volume} onChange={e=>updateIntro({volume:+e.target.value,muted:!+e.target.value})}/> {settings.volume}%</label>
            <label><input type="checkbox" disabled={settings.audio==='legacy'} checked={settings.muted || settings.audio==='legacy'} onChange={e=>updateIntro({muted:e.target.checked,volume:settings.volume||35})}/> {t('introMedia.mute')}</label>
            <button type="button" data-tone="neutral" className="pz-btn" onClick={()=>updateIntro(legacyIntro)}>{t('introMedia.reset')}</button>
          </div>}
        </div>;
      })}
    </div>
    {error && <p role="alert" className="text-warn">{t('introMedia.error')}</p>}
  </section>;
}
