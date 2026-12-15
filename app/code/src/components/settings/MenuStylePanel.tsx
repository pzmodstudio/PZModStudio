import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, CircleDot, List } from 'lucide-react';
import { MenuStyle, readMenuStyle, saveMenuStyle } from '../common/radialRules';

/** Settings > The app: the right-click menu as a list (default) or a ring of directions. */
export const MenuStylePanel: React.FC = () => {
  const { t } = useTranslation();
  const [style, setStyle] = useState<MenuStyle>(readMenuStyle);
  const pick = (s: MenuStyle) => {
    setStyle(s);
    saveMenuStyle(s);
  };
  return (
    <div data-help="settings.app.menuStyle" className="pz-panel pz-surface-glass p-4 space-y-3">
      <div className="space-y-1">
        <div className="text-xs font-bold text-slate-200">{t('settings.menuStyle.title')}</div>
        <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t('settings.menuStyle.blurb')}</p>
      </div>
      <div role="radiogroup" aria-label={t('settings.menuStyle.title')} className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {(['list', 'radial'] as const).map((s) => {
          const Icon = s === 'list' ? List : CircleDot;
          const on = style === s;
          return (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => pick(s)}
              className={`pz-card p-3 rounded-xl border text-left transition cursor-pointer ${on ? 'bg-emerald-950/40 border-emerald-500 ring-1 ring-emerald-500/50' : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'}`}
            >
              <div className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                {on ? <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" /> : <Icon className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />}
                {t(`settings.menuStyle.${s}`)}
              </div>
              <p className="pz-quiet text-[11px] text-slate-400 mt-1 leading-relaxed">{t(`settings.menuStyle.${s}Blurb`)}</p>
            </button>
          );
        })}
      </div>
      <p className="pz-quiet text-[11px] text-slate-500 max-w-2xl">{t('settings.menuStyle.keyboard')}</p>
    </div>
  );
};
