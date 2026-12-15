import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Music2, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { loadMusicTracks, musicStore, stepMusic, toggleMusic } from '../../services/music';
import { type MusicTrack, currentTrack, playlist } from '../../services/musicPick';

const KEY = 'w-7 h-7 shrink-0 flex items-center justify-center rounded-md outline-none cursor-pointer hover:bg-slate-800/70 focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed';

export const SoundtrackPlayer: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { t } = useTranslation();
  const m = musicStore.use();
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  useEffect(() => {
    let live = true;
    void loadMusicTracks().then((list) => live && setTracks(list));
    return () => {
      live = false;
    };
  }, []);
  const list = playlist(tracks);
  const now = currentTrack(tracks, m.track);
  const at = now ? list.indexOf(now) + 1 : 0;
  const none = list.length === 0;
  const name = now?.name ?? t('music.none');
  return (
    <div role="group" aria-label={t('music.player')} className={`flex items-center gap-1.5 min-w-0 ${className}`}>
      <Music2 className={`w-3.5 h-3.5 shrink-0 ${m.on ? 'text-emerald-300' : 'text-slate-500'}`} aria-hidden="true" />
      <div className="flex-1 min-w-0" aria-live="polite">
        <div className="truncate text-[12px] font-semibold text-slate-100" title={name}>{name}</div>
        <div className="pz-quiet text-[10.5px] text-slate-400">{none ? '' : t('music.position', { n: at, total: list.length })}</div>
      </div>
      <button type="button" className={KEY} disabled={none} aria-label={t('music.previous')} title={t('music.previous')} onClick={() => void stepMusic(-1)}>
        <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      <button type="button" className={`${KEY} ${m.on ? 'text-emerald-300' : ''}`} disabled={none} aria-pressed={m.on} aria-label={m.on ? t('music.pause') : t('music.play')} title={m.on ? t('music.pause') : t('music.play')} onClick={toggleMusic}>
        {m.on ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
      </button>
      <button type="button" className={KEY} disabled={none} aria-label={t('music.next')} title={t('music.next')} onClick={() => void stepMusic(1)}>
        <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  );
};
