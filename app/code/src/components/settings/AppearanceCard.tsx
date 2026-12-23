import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ImageIcon, RotateCcw } from 'lucide-react';
import { TauriService } from '../../services/tauri';
import { Appearance, GLASS_TONES, GlassTone, THEMES, currentEnv, defaultAppearance, lookIdOf, pickGlassTone, pickLook, resolveAppearance } from '../../theme/appearance';
import { KitLooks } from './KitLooks';
import { useAppearance } from '../../theme/useAppearance';
import { Button, Heading, Panel } from '../../theme/ui';
import { LookSlider } from './LookSlider';
import { clickRippleStore } from '../../services/clickRipple';
import { startupFilmStore } from '../../services/startupFilm';
import { TextLookCard } from './TextLookCard';
import { EasyReadingCard } from './EasyReadingCard';
import { CopyExplainer } from '../copies/CopyExplainer';
import type { StudioPathsUI } from '../../types';

const TONE_SWATCH: Record<GlassTone, string> = {
  classic: 'linear-gradient(135deg, #0f172a 0 45%, #34d399 45% 62%, #e2e8f0 62%)',
  warm: 'linear-gradient(135deg, #2c2616 0 45%, #e2b93b 45% 62%, #efe6cc 62%)',
};

/** Glass's colours, on its card: Classic's (the default) or the warm survival palette. */
const GlassTones: React.FC<{ look: Appearance; chosen: boolean; onPick: (tone: GlassTone) => void }> = ({ look, chosen, onPick }) => {
  const { t } = useTranslation();
  return (
    <div role="radiogroup" aria-label={t('appearance.glassTone')} className="flex flex-wrap items-center gap-1.5 px-3.5 pb-3">
      <span className="pz-quiet text-[11px] text-slate-400 mr-1">{t('appearance.glassTone')}</span>
      {GLASS_TONES.map((tone) => {
        const on = chosen && look.glassTone === tone;
        return (
          <button data-tone="look"
            key={tone}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onPick(tone)}
            className={`pz-btn flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] cursor-pointer transition ${
              on ? 'border-amber-500 text-slate-100 bg-amber-950/40' : 'border-slate-700 text-slate-300 hover:border-slate-500'
            }`}
          >
            <span className="w-3.5 h-3.5 rounded-full border border-slate-500/60" style={{ background: TONE_SWATCH[tone] }} aria-hidden="true" />
            {t(`appearance.glassTone_${tone}`)}
          </button>
        );
      })}
    </div>
  );
};

const StoreToggle: React.FC<{ store: typeof clickRippleStore; labelKey: string }> = ({ store, labelKey }) => {
  const { t } = useTranslation();
  const on = store.use();
  return (
    <Panel className="p-4 flex items-start justify-between gap-4">
      <div className="space-y-1">
        <div className="text-xs font-bold text-slate-200">{t(labelKey)}</div>
        <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t(`${labelKey}Blurb`)}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={t(labelKey)}
        onClick={() => store.set(!on)}
        className={`pz-toggle w-10 h-5 shrink-0 p-0.5 flex items-center transition cursor-pointer ${on ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'}`}
      >
        <span className="w-4 h-4 rounded-full bg-white shadow-md" />
      </button>
    </Panel>
  );
};

/** Settings > Appearance: the theme, text, the background, the panels, and fewer effects. */
export const AppearanceCard: React.FC<{ paths?: StudioPathsUI }> = ({ paths }) => {
  const { t } = useTranslation();
  const [look, save] = useAppearance();
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<Appearance>) => save({ ...look, ...patch });
  const survival = look.theme === 'survival';
  const lookId = lookIdOf(look);
  const floor = resolveAppearance(look, currentEnv()).dimFloor;

  const pick = async () => {
    setError(null);
    const file = await TauriService.pickOpenFile(t('appearance.pickFilter'), 'png,jpg,jpeg,webp,gif');
    if (!file) return;
    try {
      await TauriService.appearanceBackgroundSet(file);
      set({ bgImage: true, bgStamp: Date.now() });
    } catch (e) {
      setError(t('appearance.pickError', { error: String(e) }));
    }
  };
  const resetBackground = async () => {
    await TauriService.appearanceBackgroundClear();
    set({ bgImage: false, bgStamp: Date.now() });
  };

  return (
    <div className="space-y-4">
      <EasyReadingCard look={look} save={save} />

      <Panel className="p-4 space-y-3">
        <Heading as="h2" className="text-sm" right={<span className="pz-quiet text-[11px] font-normal normal-case tracking-normal text-slate-400">{t('appearance.blurb')}</span>}>
          {t('appearance.theme')}
        </Heading>
        <div role="radiogroup" data-help="settings.look.theme" aria-label={t('appearance.theme')} className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {THEMES.map((id) => (
            <div
              key={id}
              className={`rounded-xl border transition ${
                lookId === id ? 'bg-amber-950/40 border-amber-500 ring-1 ring-amber-500/50' : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
              }`}
            >
              <button data-tone="look" type="button" role="radio" aria-checked={lookId === id} onClick={() => save(pickLook(look, id))} className="w-full p-3.5 rounded-xl text-left cursor-pointer">
                <div className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                  {lookId === id && <Check className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />}
                  {t(`appearance.theme_${id}`)}
                </div>
                <p className="pz-quiet text-[11px] text-slate-400 mt-1 leading-relaxed">{t(`appearance.theme_${id}_blurb`)}</p>
              </button>
              {id === 'survival' && <GlassTones look={look} chosen={lookId === 'survival'} onPick={(tone) => save(pickGlassTone(look, tone))} />}
            </div>
          ))}
        </div>
        <KitLooks look={look} save={save} />
        {!survival && <p className="pz-quiet text-[11px] text-slate-500">{t('appearance.onlySurvival')}</p>}
      </Panel>

      <TextLookCard look={look} save={save} />

      <Panel data-help="settings.look.background" className={`p-4 space-y-3 ${survival ? '' : 'opacity-60'}`}>
        <Heading as="h2" className="text-sm">{t('appearance.background')}</Heading>
        {paths?.is_valid && <CopyExplainer paths={paths} kind="appearance" />}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-200 mr-2">{look.bgImage ? t('appearance.backgroundOwn') : t('appearance.backgroundDefault')}</span>
          <Button kind="pill" size="sm" disabled={!survival} onClick={() => void pick()}>
            <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" /> {t('appearance.pick')}
          </Button>
          {look.bgImage && (
            <Button kind="quiet" size="sm" disabled={!survival} onClick={() => void resetBackground()}>
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> {t('appearance.resetBackground')}
            </Button>
          )}
        </div>
        <p className="pz-quiet text-[11px] text-slate-500">{t('appearance.backgroundBlurb')}</p>
        {error && <p className="text-[11px] text-red-300 select-text">{error}</p>}
        <LookSlider label={t('appearance.blur')} value={look.bgBlur} min={0} max={40} unit="px" disabled={!survival || look.reduceEffects} onChange={(v) => set({ bgBlur: v })} />
        <LookSlider label={t('appearance.dim')} value={Math.max(look.bgDim, floor)} min={0} max={90} unit="%" disabled={!survival} onChange={(v) => set({ bgDim: v })} />
        <p className="pz-quiet text-[11px] text-slate-500">{t('appearance.dimFloor', { pct: floor })}</p>
      </Panel>

      <Panel data-help="settings.look.panels" className={`p-4 space-y-3 ${survival ? '' : 'opacity-60'}`}>
        <Heading as="h2" className="text-sm">{t('appearance.panels')}</Heading>
        <div className="pz-body flex items-center gap-3 text-xs text-slate-300">
          <span className="w-44 shrink-0">{t('appearance.paperAs')}</span>
          <div role="radiogroup" aria-label={t('appearance.paperAs')} className="flex gap-1.5">
            {(['paper', 'glass'] as const).map((k) => (
              <Button key={k} kind={look.paperAs === k ? 'primary' : 'pill'} size="sm" role="radio" aria-checked={look.paperAs === k} disabled={!survival} onClick={() => set({ paperAs: k })}>
                {t(`appearance.paperAs_${k}`)}
              </Button>
            ))}
          </div>
        </div>
        <LookSlider label={t('appearance.glassClear')} value={look.glassClear} min={0} max={100} unit="%" disabled={!survival} onChange={(v) => set({ glassClear: v })} />
        <LookSlider label={t('appearance.paperClear')} value={look.paperClear} min={0} max={100} unit="%" disabled={!survival || look.paperAs === 'glass'} onChange={(v) => set({ paperClear: v })} />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          <Panel surface="glass" className="p-3 text-[11px] text-slate-300">
            <Heading className="text-[11px]">{t('appearance.paperAs_glass')}</Heading>
          </Panel>
          <Panel surface="paper" tape className="p-3 text-[11px] text-slate-300">
            <Heading className="text-[11px]">{t('appearance.paperAs_paper')}</Heading>
          </Panel>
        </div>
      </Panel>

      <Panel className="p-4 flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-bold text-slate-200">{t('appearance.effects')}</div>
          <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t('appearance.effectsBlurb')}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={look.reduceEffects}
          data-help="settings.look.effects"
          aria-label={t('appearance.effects')}
          onClick={() => set({ reduceEffects: !look.reduceEffects })}
          className={`pz-toggle w-10 h-5 shrink-0 p-0.5 flex items-center transition cursor-pointer ${look.reduceEffects ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'}`}
        >
          <span className="w-4 h-4 rounded-full bg-white shadow-md" />
        </button>
      </Panel>

      <StoreToggle store={startupFilmStore} labelKey="appearance.startupFilm" />

      <StoreToggle store={clickRippleStore} labelKey="appearance.clickRipple" />

      <div className="flex justify-end">
        <Button
          kind="quiet"
          size="sm"
          onClick={() => {
            if (look.bgImage) void TauriService.appearanceBackgroundClear();
            save({ ...defaultAppearance(look.theme), bgStamp: Date.now() });
          }}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> {t('appearance.resetAll')}
        </Button>
      </div>
    </div>
  );
};
