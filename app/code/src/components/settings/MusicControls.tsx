import React from 'react';
import { useTranslation } from 'react-i18next';
import { LookSlider } from './LookSlider';
import { musicStore } from '../../services/music';
import { SoundtrackPlayer } from './SoundtrackPlayer';

export const MusicControls: React.FC = () => {
  const { t } = useTranslation();
  const m = musicStore.use();
  return (
    <div className="border-t border-slate-800/70 pt-2 space-y-2">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-bold text-slate-300">{t('appearance.music')}</div>
          <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t('appearance.musicBlurb')}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={m.on}
          aria-label={t('appearance.music')}
          onClick={() => musicStore.set({ ...m, on: !m.on })}
          className={`pz-toggle w-10 h-5 shrink-0 p-0.5 flex items-center transition cursor-pointer ${m.on ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'}`}
        >
          <span className="w-4 h-4 rounded-full bg-white shadow-md" />
        </button>
      </div>
      <SoundtrackPlayer className="max-w-md" />
      <LookSlider label={t('appearance.musicVolume')} value={m.volume} min={0} max={100} unit="%" disabled={!m.on} onChange={(v) => musicStore.set({ ...m, volume: v })} />
    </div>
  );
};
