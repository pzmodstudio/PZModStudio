import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Settings2, Volume2, VolumeX } from 'lucide-react';
import { uiSoundStore } from '../../../services/uiSound';
import { musicStore } from '../../../services/music';
import { MUSIC_DEFAULT } from '../../../services/musicPick';
import { SoundtrackPlayer } from '../../settings/SoundtrackPlayer';
import { goTo } from '../../common/goTo';
import { masterOf, setMaster, soundIsOn, turnUiOn } from '../../../utils/soundQuick';

export const SOUND_CARD_ID = 'pz-sound-settings';

export const openSoundSettings = (): void => {
  void goTo({ screen: 'SETTINGS', sub: 'LOOK', target: () => document.getElementById(SOUND_CARD_ID) });
};

const Switch: React.FC<{
  label: string;
  on: boolean;
  disabled?: boolean;
  hint?: string;
  onChange?: (on: boolean) => void;
}> = ({ label, on, disabled, hint, onChange }) => (
  <div className={`flex items-center gap-3 py-1 ${disabled ? 'opacity-60' : ''}`} title={hint}>
    <div className="flex-1 min-w-0">
      <div className="text-[11px]">{label}</div>
      {hint && <div className="pz-quiet text-[10px] opacity-70">{hint}</div>}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange?.(!on)}
      className={`pz-toggle w-9 h-5 shrink-0 p-0.5 flex items-center outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${disabled ? '' : 'cursor-pointer'} ${on ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'}`}
    >
      <span className="w-4 h-4 rounded-full bg-white shadow-md" />
    </button>
  </div>
);

export const TraySound: React.FC<{
  side: 'bottom' | 'top';
  bind: (label: string) => object;
  hideTip: () => void;
  onOpen: (open: boolean) => void;
}> = ({ side, bind, hideTip, onOpen }) => {
  const { t } = useTranslation();
  const ui = uiSoundStore.use();
  const music = musicStore.use();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const button = useRef<HTMLButtonElement | null>(null);
  const on = soundIsOn(ui, music);
  const label = on ? t('taskbar.sound.on') : t('taskbar.sound.off');

  useEffect(() => {
    onOpen(open);
    if (!open) return;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    const onDown = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [open, onOpen]);

  const loud = masterOf({ ui: ui.volume, music: music.volume });
  const setLoud = (v: number) => {
    const next = setMaster({ ui: ui.volume, music: music.volume }, v);
    uiSoundStore.set({ ...uiSoundStore.get(), volume: next.ui });
    musicStore.set({ ...musicStore.get(), volume: next.music });
  };
  const setUi = (v: boolean) => uiSoundStore.set(v ? turnUiOn(ui) : { ...ui, on: false });
  const setMusic = (v: boolean) =>
    musicStore.set(
      v
        ? {
            ...music,
            on: true,
            volume: music.volume > 0 ? music.volume : MUSIC_DEFAULT.volume,
          }
        : { ...music, on: false },
    );

  return (
    <span ref={wrap} className="relative shrink-0 flex items-center">
      <button
        ref={button}
        type="button"
        data-sound={on ? 'on' : 'off'}
        className={`pz-bar-btn pz-tray-item shrink-0 h-8 flex items-center rounded-lg px-2 outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 cursor-pointer hover:bg-slate-800/70 ${on ? 'text-slate-200' : 'text-slate-500'}`}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        {...bind(label)}
        onClick={() => {
          hideTip();
          setOpen(!open);
        }}
      >
        {on ? <Volume2 className="w-4 h-4" aria-hidden="true" /> : <VolumeX className="w-4 h-4" aria-hidden="true" />}
      </button>
      {open && (
        <div
          ref={box}
          role="dialog"
          tabIndex={-1}
          aria-label={t('taskbar.sound.title')}
          className={`pz-menu pz-float pz-tray-pop absolute right-0 z-[96] w-[17rem] max-w-[calc(100vw-1rem)] rounded-xl border border-slate-700 bg-slate-900/98 text-slate-200 shadow-2xl outline-none p-3 space-y-1 ${side === 'bottom' ? 'bottom-full mb-3' : 'top-full mt-3'}`}
        >
          <div className="text-xs font-bold pb-1">{t('taskbar.sound.title')}</div>
          <Switch label={t('appearance.sounds')} on={ui.on} onChange={setUi} />
          <Switch label={t('appearance.music')} on={music.on} onChange={setMusic} />
          <SoundtrackPlayer className="pb-1" />
          <Switch label={t('taskbar.sound.film')} on={ui.on} disabled hint={t('taskbar.sound.filmHint')} />
          <label className="flex items-center gap-2 pt-1 text-[11px]">
            <span className="shrink-0">{t('taskbar.sound.volume')}</span>
            <input type="range" min={0} max={100} value={loud} onChange={(e) => setLoud(Number(e.target.value))} className="pz-range flex-1 min-w-0 accent-amber-500 cursor-pointer" />
            <span className="w-9 text-right font-mono opacity-70">{loud}%</span>
          </label>
          <div className="border-t border-slate-800/70 pt-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                openSoundSettings();
              }}
              data-tone="look"
              className="pz-menu-item w-full flex items-center gap-1.5 rounded px-1.5 py-1 text-[11px] font-medium text-emerald-300 hover:text-emerald-200 hover:bg-slate-800/70 outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
              {t('taskbar.sound.more')}
            </button>
          </div>
        </div>
      )}
    </span>
  );
};
