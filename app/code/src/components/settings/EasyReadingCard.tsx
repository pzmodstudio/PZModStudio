import React from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen } from 'lucide-react';
import { Appearance } from '../../theme/appearance';
import { TEXT_LIMITS, TextLook, defaultText } from '../../theme/text';
import { EASY_READING, easyReadingOn } from '../../theme/easyReading';
import { Button, Heading, Panel } from '../../theme/ui';
import { LookSlider } from './LookSlider';

const Switch: React.FC<{ label: string; hint: string; on: boolean; onFlip: () => void }> = ({ label, hint, on, onFlip }) => (
  <div className="flex items-center justify-between gap-4 max-w-2xl">
    <div className="min-w-0">
      <div className="pz-subtitle text-xs font-semibold text-slate-200">{label}</div>
      <p className="pz-quiet text-[11px] text-slate-400">{hint}</p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onFlip}
      className={`pz-toggle w-10 h-5 shrink-0 p-0.5 flex items-center transition cursor-pointer ${on ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'}`}
    >
      <span className="w-4 h-4 rounded-full bg-white shadow-md" />
    </button>
  </div>
);

export const EasyReadingCard: React.FC<{ look: Appearance; save: (next: Appearance) => void }> = ({ look, save }) => {
  const { t } = useTranslation();
  const text = look.text;
  const set = (patch: Partial<TextLook>) => save({ ...look, text: { ...text, ...patch } });
  const on = easyReadingOn(text);
  return (
    <Panel className="p-4 space-y-3" data-help="settings.look.easyReading">
      <Heading
        as="h2"
        className="text-sm"
        right={
          <Button kind={on ? 'pill' : 'primary'} size="sm" className="tracking-normal" onClick={() => set(on ? { size: defaultText().size, contrast: 'normal', weight: 'normal' } : EASY_READING)}>
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" /> {t(on ? 'appearance.easyOff' : 'appearance.easyOn')}
          </Button>
        }
      >
        {t('appearance.easyTitle')}
      </Heading>
      <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t('appearance.easyBlurb')}</p>
      <div className="max-w-2xl" data-help="settings.look.textSize">
        <LookSlider label={t('appearance.textSize')} value={text.size} min={TEXT_LIMITS.size[0]} max={TEXT_LIMITS.size[1]} step={5} unit="%" onChange={(v) => set({ size: v })} />
        <p className="pz-quiet text-[11px] text-slate-500 mt-1">{t('appearance.textSizeKeys')}</p>
      </div>
      <Switch label={t('appearance.easyContrast')} hint={t('appearance.easyContrastHint')} on={text.contrast === 'high'} onFlip={() => set({ contrast: text.contrast === 'high' ? 'normal' : 'high' })} />
      <Switch label={t('appearance.easyWeight')} hint={t('appearance.easyWeightHint')} on={text.weight === 'bold'} onFlip={() => set({ weight: text.weight === 'bold' ? 'normal' : 'bold' })} />
      <div className="pz-card-flat border border-slate-800 bg-slate-950/60 px-3 py-2.5 space-y-1 max-w-2xl" aria-live="polite">
        <p className="pz-section-title text-sm font-bold text-slate-100">{t('appearance.easySampleTitle')}</p>
        <p className="pz-body text-xs text-slate-300">{t('appearance.easySampleBody')}</p>
        <p className="pz-quiet text-[11px] text-slate-500">{t('appearance.easySampleHint')}</p>
      </div>
    </Panel>
  );
};
