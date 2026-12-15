import React from 'react';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { saveTaskbar, useTaskbarSettings } from '../../services/taskbar';
import { TaskbarSettings } from '../../utils/taskbar';
import { patchOwnLayout, useEffectiveLayout, useWorkLayouts } from '../../services/workLayout';
import { layoutName } from '../../utils/workLayouts';

/** Settings > Appearance: the bar at the window's edge (pins and what is going on), where, and whether it hides. */
export const TaskbarPanel: React.FC = () => {
  const { t } = useTranslation();
  const raw = useTaskbarSettings();
  // An own layout keeps its bar: these change it. Bar only and Compact fix on/off and hiding themselves.
  const layout = useEffectiveLayout();
  const layouts = useWorkLayouts();
  const own = layout.id.startsWith('own:');
  const fixed = layout.id === 'bar' || layout.id === 'compact';
  const s = own || fixed ? layout.bar : raw;
  const set = (patch: Partial<TaskbarSettings>) => {
    if (!own) return saveTaskbar({ ...raw, ...patch });
    const next = { ...s, ...patch };
    patchOwnLayout(layout.id, { bar: !next.on ? 'off' : next.autoHide ? 'auto' : 'shown', position: next.position });
  };
  const choice = (on: boolean, label: string, blurb: string, pick: () => void, disabled = false) => (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={pick}
      disabled={disabled}
      className={`pz-card p-3 rounded-xl border text-left transition cursor-pointer disabled:opacity-50 disabled:cursor-default ${on ? 'bg-emerald-950/40 border-emerald-500 ring-1 ring-emerald-500/50' : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'}`}
    >
      <div className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
        {on && <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />}
        {label}
      </div>
      <p className="pz-quiet text-[11px] text-slate-400 mt-1 leading-relaxed">{blurb}</p>
    </button>
  );
  return (
    <div className="pz-panel pz-surface-glass p-4 space-y-3" data-help="settings.look.taskbar">
      <div className="space-y-1">
        <div className="text-xs font-bold text-slate-200">{t('taskbar.settings.title')}</div>
        <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t('taskbar.settings.blurb')}</p>
        {(own || fixed) && <p className="text-[11px] text-amber-300/90 max-w-2xl">{t(own ? 'layouts.barOwn' : 'layouts.barFixed', { name: layoutName(layouts, layout.id, t) })}</p>}
      </div>
      <div role="radiogroup" aria-label={t('taskbar.settings.title')} className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {choice(s.on, t('taskbar.settings.on'), t('taskbar.settings.onBlurb'), () => set({ on: true }), fixed)}
        {choice(!s.on, t('taskbar.settings.off'), t('taskbar.settings.offBlurb'), () => set({ on: false }), fixed || layout.column === 'none')}
      </div>
      {s.on && (
        <>
          <div role="radiogroup" aria-label={t('taskbar.settings.position')} className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {choice(s.position === 'bottom', t('taskbar.settings.bottom'), t('taskbar.settings.bottomBlurb'), () => set({ position: 'bottom' }))}
            {choice(s.position === 'top', t('taskbar.settings.top'), t('taskbar.settings.topBlurb'), () => set({ position: 'top' }))}
          </div>
          <label className="flex items-start gap-2 text-xs text-slate-200 cursor-pointer max-w-2xl">
            <input type="checkbox" checked={s.autoHide} disabled={fixed} onChange={(e) => set({ autoHide: e.target.checked })} className="mt-0.5 accent-emerald-500" />
            <span>
              <span className="font-bold">{t('taskbar.settings.autoHide')}</span>
              <span className="pz-quiet block text-[11px] text-slate-400 mt-0.5">{t('taskbar.settings.autoHideBlurb')}</span>
            </span>
          </label>
        </>
      )}
    </div>
  );
};
