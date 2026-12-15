import React from 'react';
import { useTranslation } from 'react-i18next';
import { clickRippleStore } from '../../services/clickRipple';
import { Panel } from '../../theme/ui';

export const ClickRippleToggle: React.FC = () => {
  const { t } = useTranslation();
  const on = clickRippleStore.use();
  return (
    <Panel className="p-4 flex items-start justify-between gap-4">
      <div className="space-y-1">
        <div className="text-xs font-bold text-slate-200">{t('appearance.clickRipple')}</div>
        <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t('appearance.clickRippleBlurb')}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={t('appearance.clickRipple')}
        onClick={() => clickRippleStore.set(!on)}
        className={`pz-toggle w-10 h-5 shrink-0 p-0.5 flex items-center transition cursor-pointer ${on ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'}`}
      >
        <span className="w-4 h-4 rounded-full bg-white shadow-md" />
      </button>
    </Panel>
  );
};
