import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Volume2, VolumeX } from 'lucide-react';
import { musicStore } from '../../services/music';
import { SoundtrackPlayer } from '../settings/SoundtrackPlayer';
import { useModThumb } from '../../services/modThumbs';
import type { ModInfo } from '../../types';
import type { StudioPathsUI } from '../settings/SettingsModule';
import './refugeAudio.css';

const words = {
  en: ['Mod collection','Previous sleeves','Next sleeves','Enlarge','Reduce'],
  es: ['Colección de mods','Portadas anteriores','Portadas siguientes','Ampliar','Reducir'],
  fr: ['Collection de mods','Pochettes précédentes','Pochettes suivantes','Agrandir','Réduire'],
  de: ['Mod-Sammlung','Vorige Cover','Nächste Cover','Vergrößern','Verkleinern'],
  'pt-BR': ['Coleção de mods','Capas anteriores','Próximas capas','Ampliar','Reduzir'],
  ru: ['Коллекция модов','Предыдущие обложки','Следующие обложки','Увеличить','Уменьшить'],
  'zh-CN': ['模组收藏','上一组封面','下一组封面','放大','缩小'],
};

function useObject() {
  const { i18n } = useTranslation();
  const [large, zoom] = useState(false);
  const copy = words[(i18n.resolvedLanguage || i18n.language) as keyof typeof words] ?? words.en;
  return {
    copy,
    props: {
      'data-enlarged': large,
      onBlur: (event: React.FocusEvent) => { if (!event.currentTarget.contains(event.relatedTarget)) zoom(false); },
      onKeyDown: (event: React.KeyboardEvent) => {
        if (large && event.key === 'Escape') { event.stopPropagation(); zoom(false); }
      },
    },
    enlarge: <button type="button" className="rf-enlarge" title={copy[large ? 4 : 3]} aria-label={copy[large ? 4 : 3]} aria-expanded={large} onClick={() => zoom(!large)}>
      {large ? <Minimize2 /> : <Maximize2 />}
    </button>,
  };
}

const volume = (value: number) => musicStore.set({ ...musicStore.get(), volume: Math.round(Math.max(0, Math.min(100, value))) });

export function RefugeRadio() {
  const { t } = useTranslation();
  const m = musicStore.use();
  const { props, enlarge } = useObject();
  const drag = useRef<number | null>(null);
  const dial = useRef<HTMLDivElement>(null);
  const previous = useRef(30);
  useEffect(() => {
    const el = dial.current;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      volume(musicStore.get().volume - 4 * Math.sign(event.deltaY));
    };
    el?.addEventListener('wheel', wheel, { passive: false });
    return () => el?.removeEventListener('wheel', wheel);
  }, []);
  const mute = t(m.volume ? 'introMedia.mute' : 'introMedia.unmute');
  const label = t('appearance.musicVolume');
  return <div className="rf-object rf-radio" {...props}>
    <SoundtrackPlayer className="rf-player" />
    {enlarge}
    <button type="button" className="rf-mute" title={mute} aria-label={mute} onClick={() => {
      if (m.volume) previous.current = m.volume;
      volume(m.volume ? 0 : previous.current);
    }}>{m.volume ? <Volume2 /> : <VolumeX />}</button>
    <div ref={dial} className="rf-dial" role="slider" tabIndex={0} aria-label={label} title={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={m.volume}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = m.volume + e.clientY; }}
      onPointerMove={e => { if (drag.current !== null) volume(drag.current - e.clientY); }}
      onLostPointerCapture={() => { drag.current = null; }}
      onKeyDown={e => {
        const values: Record<string, number> = { ArrowRight:m.volume+2, ArrowUp:m.volume+2, ArrowLeft:m.volume-2, ArrowDown:m.volume-2, Home:0, End:100 };
        if (typeof values[e.key] === 'number') { e.preventDefault(); e.stopPropagation(); volume(values[e.key]); }
      }}>
      <i style={{transform:'rotate('+(m.volume*2.7-135)+'deg)'}} />{m.volume}%
    </div>
  </div>;
}

interface CrateProps {
  mods: ModInfo[];
  paths: StudioPathsUI;
  onShowMod: (id: string) => void;
}

function Sleeve({mod, paths, onShowMod}: Omit<CrateProps,'mods'> & {mod:ModInfo}) {
  const image = useModThumb(paths, mod.poster_url || mod.icon_path || null, null, null);
  const name = mod.name || mod.mod_id;
  return <button type="button" className="rf-sleeve" aria-label={name} title={name} onClick={() => onShowMod(mod.mod_id)}>
    <span><i aria-hidden="true" />{image && <img src={image} alt="" />}<strong>{name}</strong></span>
  </button>;
}

export function RefugeCrate({ mods, paths, onShowMod }: CrateProps) {
  const { copy, props, enlarge } = useObject();
  const [page, setPage] = useState(0);
  const list = mods.filter(m => !m.not_installed);
  const pages = Math.max(1, Math.ceil(list.length/4));
  const index = page % pages;
  const start = index*4;
  return <div role="group" aria-label={copy[0]} className="rf-object rf-box" {...props}>
    <div className="rf-records">{list.slice(start,start+4).map(mod => <Sleeve key={mod.mod_id} {...{mod,paths,onShowMod}} />)}</div>
    <div className="rf-plank">
      <button type="button" disabled={pages===1} aria-label={copy[1]} title={copy[1]} onClick={() => setPage((index+pages-1)%pages)}><ChevronLeft /></button>
      <div aria-live="polite">{copy[0]}<br />{list.length ? (start+1)+'–'+Math.min(start+4,list.length)+' / ' : ''}{list.length}</div>
      <button type="button" disabled={pages===1} aria-label={copy[2]} title={copy[2]} onClick={() => setPage((index+1)%pages)}><ChevronRight /></button>
    </div>
    {enlarge}
  </div>;
}
