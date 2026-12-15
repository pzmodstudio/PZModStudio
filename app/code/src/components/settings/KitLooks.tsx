import React from 'react';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { Appearance, lookIdOf, pickLook } from '../../theme/appearance';
import { KitTheme, kitLookId, kitOption, kitPalette, kitsSupported } from '../../theme/kits';
import { useKitManifest } from '../../theme/KitFrame';

const STAGE: Record<string, 'wip' | 'soon'> = { survival: 'wip', lab: 'soon', country: 'soon', military: 'soon', occult: 'soon' };

/** A small picture of the kit in an option: its frame colour round its surface, a heading, a button. */
const Swatch: React.FC<{ theme: KitTheme; option: string | null }> = ({ theme, option }) => {
  const p = kitPalette(theme, option);
  return (
    <span
      aria-hidden="true"
      className="block w-full h-12 rounded-md overflow-hidden"
      style={{ border: `4px solid ${p.btnEdge}`, background: `radial-gradient(ellipse at 85% 0%, ${p.accent}55, transparent 65%), ${p.surface}` }}
    >
      <span className="flex items-center justify-between h-full px-2 gap-2">
        <span className="h-1.5 w-10 rounded-full" style={{ background: p.head }} />
        <span className="h-4 w-9 rounded-sm" style={{ background: `linear-gradient(${p.btnTop}, ${p.btnBot})`, boxShadow: `0 2px 0 ${p.btnEdge}` }} />
      </span>
    </span>
  );
};

/**
 * Settings > Appearance: the PZ Kit Forge kits as looks beside Survival glass and Classic, each with
 * its recolour options. Hidden, with a note, where the webview cannot draw them (some WebKitGTK).
 */
export const KitLooks: React.FC<{ look: Appearance; save: (a: Appearance) => void }> = ({ look, save }) => {
  const { t } = useTranslation();
  const manifest = useKitManifest();
  const supported = kitsSupported();
  const chosen = lookIdOf(look);
  if (!manifest || !manifest.themes.length) return null;
  if (!supported) return <p className="pz-quiet text-[11px] text-slate-500">{t('appearance.kits.unsupported')}</p>;

  const choose = (theme: KitTheme, option?: string) => {
    const next = pickLook(look, kitLookId(theme.key));
    save(option ? { ...next, kitOptions: { ...next.kitOptions, [theme.key]: option } } : next);
  };

  return (
    <div className="space-y-2 pt-1">
      <div className="text-[11px] font-bold text-slate-300">{t('appearance.kits.title')}</div>
      <p className="pz-quiet text-[11px] text-slate-500">{t('appearance.kits.blurb')}</p>
      <div role="radiogroup" aria-label={t('appearance.kits.title')} className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {manifest.themes.map((theme) => {
          const id = kitLookId(theme.key);
          const on = chosen === id;
          const opt = kitOption(theme, look.kitOptions[theme.key]);
          const name = t(`appearance.kits.name_${theme.key}`, { defaultValue: theme.name });
          const stage = STAGE[theme.key];
          const locked = stage === 'soon' && !on;
          return (
            <div
              key={theme.key}
              className={`pz-card p-3 rounded-xl border transition ${on ? 'bg-amber-950/40 border-amber-500 ring-1 ring-amber-500/50' : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'} ${locked ? 'opacity-50 grayscale' : ''}`}
            >
              <button type="button" role="radio" aria-checked={on} aria-disabled={locked} disabled={locked} onClick={() => choose(theme)} className={`w-full text-left space-y-2 ${locked ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
                <Swatch theme={theme} option={opt} />
                <span className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                  {on && <Check className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />}
                  {name}
                  {stage && <span className={`ml-auto rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide border ${stage === 'wip' ? 'border-amber-600/60 text-amber-300' : 'border-slate-600 text-slate-400'}`}>{t(`appearance.kits.stage_${stage}`)}</span>}
                </span>
                <span className="pz-quiet block text-[11px] text-slate-400 leading-relaxed">{t(`appearance.kits.blurb_${theme.key}`, { defaultValue: '' })}</span>
              </button>
              {theme.recolour && !locked && (
                <div role="radiogroup" aria-label={t(`appearance.kits.attr_${theme.recolour.attr}`, { defaultValue: theme.recolour.attr })} className="flex flex-wrap items-center gap-1.5 mt-2">
                  <span className="pz-quiet text-[10px] text-slate-500 mr-1">{t(`appearance.kits.attr_${theme.recolour.attr}`, { defaultValue: theme.recolour.attr })}</span>
                  {Object.entries(theme.recolour.options).map(([name, o]) => {
                    const p = kitPalette(theme, name);
                    const picked = on && opt === name;
                    const label = t(`appearance.kits.opt_${theme.recolour!.attr}_${name}`, { defaultValue: o.label });
                    return (
                      <button data-tone="look"
                        key={name}
                        type="button"
                        role="radio"
                        aria-checked={picked}
                        title={label}
                        onClick={() => choose(theme, name)}
                        className={`pz-btn flex items-center gap-1 rounded-full pl-1 pr-2 py-0.5 text-[10px] border cursor-pointer ${picked ? 'border-amber-500 text-slate-100' : 'border-slate-800 text-slate-400 hover:border-slate-700'}`}
                      >
                        <span className="w-3 h-3 rounded-full" style={{ background: `linear-gradient(${p.btnTop}, ${p.btnBot})` }} aria-hidden="true" />
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
