import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { FileAudio, RotateCcw, Volume2 } from 'lucide-react';
import { Button, Panel } from '../../theme/ui';
import { LookSlider } from './LookSlider';
import { MusicControls } from './MusicControls';
import { SoundSwapPicker } from './SoundSwapPicker';
import { SOUND_CARD_ID } from '../layout/taskbar/TraySound';
import { TauriService } from '../../services/tauri';
import { MediaFile, MediaService } from '../../services/media';
import { UI_SOUNDS, UiSound, onOwnSounds, ownSounds, reloadOwnSounds, tryUiSound, uiSoundStore } from '../../services/uiSound';

let ownSnapshot = ownSounds();
const subscribeOwn = (fn: () => void) =>
  onOwnSounds(() => {
    ownSnapshot = ownSounds();
    fn();
  });

const SoundSwitch: React.FC<{ label: string; on: boolean; disabled: boolean; onChange: (on: boolean) => void }> = ({ label, on, disabled, onChange }) => (
  <label className={`flex items-center gap-2 text-[11px] text-slate-300 select-none ${disabled ? 'opacity-50' : 'cursor-pointer'}`}>
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`pz-toggle w-8 h-4 shrink-0 p-0.5 flex items-center transition ${disabled ? '' : 'cursor-pointer'} ${on ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'}`}
    >
      <span className="w-3 h-3 rounded-full bg-white shadow-md" />
    </button>
    {label}
  </label>
);

/** Settings > Appearance: the interface's own small sounds (menus), off until switched on, how loud, and a file of your own per sound. */
export const InterfaceSoundsCard: React.FC = () => {
  const { t } = useTranslation();
  const s = uiSoundStore.use();
  const mine = useSyncExternalStore(subscribeOwn, () => ownSnapshot);
  const [open, setOpen] = useState(false);
  const [kept, setKept] = useState<MediaFile[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void reloadOwnSounds();
  }, []);
  useEffect(() => {
    if (open) void MediaService.list('sounds').then(setKept, () => setKept([]));
  }, [open, mine]);

  const choose = async (kind: UiSound, source?: string) => {
    setError(null);
    const file = source ?? (await TauriService.pickOpenFile(t('media.soundFilter'), 'wav,ogg,mp3'));
    if (!file) return;
    try {
      await MediaService.soundSet(kind, file);
      await reloadOwnSounds();
    } catch (e) {
      setError(t('media.soundError', { error: String(e) }));
    }
  };
  const back = async (kind: UiSound) => {
    await MediaService.soundClear(kind).catch(() => undefined);
    await reloadOwnSounds();
  };

  return (
    <Panel id={SOUND_CARD_ID} className="p-4 space-y-3 scroll-mt-4">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-bold text-slate-200">{t('appearance.sounds')}</div>
          <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t('appearance.soundsBlurb')}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={s.on}
          aria-label={t('appearance.sounds')}
          onClick={() => uiSoundStore.set({ ...s, on: !s.on })}
          className={`pz-toggle w-10 h-5 shrink-0 p-0.5 flex items-center transition cursor-pointer ${s.on ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'}`}
        >
          <span className="w-4 h-4 rounded-full bg-white shadow-md" />
        </button>
      </div>
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <LookSlider label={t('appearance.soundsVolume')} value={s.volume} min={0} max={100} unit="%" disabled={!s.on} onChange={(v) => uiSoundStore.set({ ...s, volume: v })} />
        </div>
        <Button kind="quiet" size="sm" disabled={!s.on || s.volume === 0} onClick={() => tryUiSound('click', s.volume)}>
          <Volume2 className="w-3.5 h-3.5" aria-hidden="true" /> {t('appearance.soundsTry')}
        </Button>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <SoundSwitch label={t('appearance.soundsHover')} on={s.hover} disabled={!s.on} onChange={(v) => uiSoundStore.set({ ...s, hover: v })} />
        <SoundSwitch label={t('appearance.soundsCrash')} on={s.crash} disabled={!s.on} onChange={(v) => uiSoundStore.set({ ...s, crash: v })} />
      </div>
      <MusicControls />
      <SoundSwapPicker volume={s.volume} />
      <div className="border-t border-slate-800/70 pt-2">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="text-[11px] font-bold text-slate-300 hover:text-slate-100 cursor-pointer">
          {open ? '▾' : '▸'} {t('media.ownSounds')} {Object.keys(mine).length > 0 && <span className="font-normal text-slate-500">({Object.keys(mine).length})</span>}
        </button>
        {open && (
          <div className="mt-2 space-y-1.5">
            <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t('media.ownSoundsBlurb')}</p>
            {UI_SOUNDS.map((kind) => {
              const name = mine[kind];
              const others = kept.filter((f) => f.name !== name);
              return (
                <div key={kind} className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="w-36 text-slate-300">{t(`media.sound_${kind}`)}</span>
                  <span className={`min-w-0 truncate max-w-[14rem] ${name ? 'text-amber-300 font-mono' : 'text-slate-500'}`} title={name}>
                    {name ?? t('media.studioSound')}
                  </span>
                  <Button kind="quiet" size="sm" disabled={s.volume === 0} onClick={() => tryUiSound(kind, s.volume || 40)} aria-label={t('appearance.soundsTry')}>
                    <Volume2 className="w-3 h-3" aria-hidden="true" />
                  </Button>
                  <Button kind="pill" size="sm" onClick={() => void choose(kind)}>
                    <FileAudio className="w-3 h-3" aria-hidden="true" /> {t('media.chooseSound')}
                  </Button>
                  {others.length > 0 && (
                    <select
                      value=""
                      onChange={(e) => e.target.value && void choose(kind, e.target.value)}
                      aria-label={t('media.usedBefore')}
                      className="pz-input pz-field px-1.5 py-0.5 text-[11px] text-slate-200 cursor-pointer max-w-[12rem]"
                    >
                      <option value="">{t('media.usedBefore')}</option>
                      {others.map((f) => (
                        <option key={f.name} value={f.path}>
                          {f.original || f.name}
                        </option>
                      ))}
                    </select>
                  )}
                  {name && (
                    <Button kind="quiet" size="sm" onClick={() => void back(kind)}>
                      <RotateCcw className="w-3 h-3" aria-hidden="true" /> {t('media.backToStudio')}
                    </Button>
                  )}
                </div>
              );
            })}
            {error && <p className="text-[11px] text-rose-300">{error}</p>}
          </div>
        )}
      </div>
    </Panel>
  );
};
