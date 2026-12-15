import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Pencil, RotateCcw, Save, Trash2 } from 'lucide-react';
import { chooseColumnView, getLayoutProfile, pickLayout, removeLayout, resetModules, saveCurrentAs, saveWorkLayouts, useEffectiveLayout, useLayoutProfile, useWorkLayouts } from '../../services/workLayout';
import { useSidebarModules } from '../../hooks/useSidebarModules';
import { isDefaultModules } from '../../utils/sidebarModules';
import { NAME_MAX, layoutIds, layoutName, renameOwnLayout, setPerProfile } from '../../utils/workLayouts';
import { keysText } from '../../utils/shortcuts';

const VIEWS = [
  { key: 'list', v: 'list' },
  { key: 'icons', v: 'icons' },
  { key: 'grid2', v: 'grid', n: 2 },
  { key: 'grid3', v: 'grid', n: 3 },
  { key: 'banner', v: 'banner' },
] as const;

/** Settings > Appearance: the work layouts, whether each profile keeps its own, and how the column draws its modules. */
export const WorkLayoutPanel: React.FC = () => {
  const { t } = useTranslation();
  const s = useWorkLayouts();
  const layout = useEffectiveLayout();
  const profile = useLayoutProfile();
  const mods = useSidebarModules();
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);

  const card = (id: string) => {
    const on = layout.id === id;
    const isOwn = id.startsWith('own:');
    return (
      <div key={id} className={`pz-card p-3 rounded-xl border transition ${on ? 'bg-emerald-950/40 border-emerald-500 ring-1 ring-emerald-500/50' : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'}`}>
        <button type="button" role="radio" aria-checked={on} onClick={() => pickLayout(id)} className="w-full text-left cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-md">
          <div className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
            {on && <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />}
            {layoutName(s, id, t)}
          </div>
          <p className="pz-quiet text-[11px] text-slate-400 mt-1 leading-relaxed">{t(`layouts.blurb.${isOwn ? 'own' : id}`)}</p>
        </button>
        {isOwn && (
          <div className="flex gap-1 mt-2">
            <button data-tone="neutral" type="button" onClick={() => setRenaming({ id, name: layoutName(s, id, t) })} className="pz-btn pz-button pz-btn-pill flex items-center gap-1 px-2 py-0.5 text-[11px]">
              <Pencil className="w-3 h-3" aria-hidden="true" /> {t('layouts.rename')}
            </button>
            <button data-tone="danger" type="button" onClick={() => removeLayout(id)} className="pz-btn pz-button pz-btn-pill flex items-center gap-1 px-2 py-0.5 text-[11px] text-red-300">
              <Trash2 className="w-3 h-3" aria-hidden="true" /> {t('layouts.remove')}
            </button>
          </div>
        )}
        {renaming?.id === id && (
          <form
            className="flex gap-1 mt-2"
            onSubmit={(e) => {
              e.preventDefault();
              saveWorkLayouts(renameOwnLayout(s, id, renaming.name));
              setRenaming(null);
            }}
          >
            <input autoFocus value={renaming.name} maxLength={NAME_MAX} onChange={(e) => setRenaming({ id, name: e.target.value })} aria-label={t('layouts.rename')} className="pz-input pz-field flex-1 min-w-0 px-2 py-1 text-xs" />
            <button data-tone="neutral" type="submit" disabled={!renaming.name.trim()} className="pz-btn pz-button pz-btn-pill px-2 py-0.5 text-[11px] disabled:opacity-40">{t('layouts.ok')}</button>
          </form>
        )}
      </div>
    );
  };

  const shownView = layout.column === 'icons' ? 'icons' : layout.view ?? mods.state.view;
  const shownCols = layout.cols ?? mods.state.cols;
  const viewsApply = layout.column !== 'none' && layout.id !== 'compact';

  return (
    <div className="pz-panel pz-surface-glass p-4 space-y-4" data-help="settings.look.layouts">
      <div className="space-y-1">
        <div className="text-xs font-bold text-slate-200">{t('layouts.title')}</div>
        <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t('layouts.settingsBlurb', { keys: keysText(t, 'nextLayout') })}</p>
      </div>
      <div role="radiogroup" aria-label={t('layouts.title')} className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {layoutIds(s).map(card)}
      </div>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          saveCurrentAs(name);
          setName('');
        }}
      >
        <label className="pz-body text-xs text-slate-300" htmlFor="pz-layout-name">{t('layouts.saveAs')}</label>
        <input id="pz-layout-name" value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder={t('layouts.namePlaceholder')} className="pz-input pz-field w-56 px-2 py-1 text-xs" />
        <button data-tone="neutral" type="submit" disabled={!name.trim()} className="pz-btn pz-button pz-btn-pill flex items-center gap-1 px-2.5 py-1 text-xs disabled:opacity-40">
          <Save className="w-3.5 h-3.5" aria-hidden="true" /> {t('layouts.save')}
        </button>
        <span className="pz-quiet text-[11px] text-slate-500">{t('layouts.saveHint')}</span>
      </form>

      <div className="space-y-1.5">
        <div className="text-xs font-bold text-slate-200">{t('layouts.perProfile.title')}</div>
        <div role="radiogroup" aria-label={t('layouts.perProfile.title')} className="flex flex-wrap gap-1.5">
          {([false, true] as const).map((on) => (
            <button data-tone="neutral"
              key={String(on)}
              type="button"
              role="radio"
              aria-checked={s.perProfile === on}
              onClick={() => saveWorkLayouts(setPerProfile(s, on, getLayoutProfile()))}
              className={`pz-btn px-2.5 py-1 rounded-md border text-xs cursor-pointer ${s.perProfile === on ? 'border-emerald-500 bg-emerald-900/50 text-emerald-100' : 'border-slate-700 text-slate-300 hover:bg-slate-800'}`}
            >
              {t(on ? 'layouts.perProfile.each' : 'layouts.perProfile.same')}
            </button>
          ))}
        </div>
        <p className="pz-quiet text-[11px] text-slate-500">{t(s.perProfile ? (profile ? 'layouts.perProfile.eachHint' : 'layouts.perProfile.noProfile') : 'layouts.perProfile.sameHint')}</p>
      </div>

      <div className="space-y-1.5">
        <div className="text-xs font-bold text-slate-200">{t('nav.views.title')}</div>
        <div role="radiogroup" aria-label={t('nav.views.title')} className="flex flex-wrap gap-1.5">
          {VIEWS.map((x) => {
            const on = shownView === x.v && (x.v !== 'grid' || shownCols === x.n);
            return (
              <button data-tone="neutral"
                key={x.key}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={!viewsApply}
                onClick={() => chooseColumnView(x.v, 'n' in x ? x.n : undefined)}
                className={`pz-btn px-2.5 py-1 rounded-md border text-xs cursor-pointer disabled:opacity-40 disabled:cursor-default ${on ? 'border-emerald-500 bg-emerald-900/50 text-emerald-100' : 'border-slate-700 text-slate-300 hover:bg-slate-800'}`}
              >
                {t(`nav.views.${x.key}`)}
              </button>
            );
          })}
        </div>
        <p className="pz-quiet text-[11px] text-slate-500">{t(viewsApply ? 'nav.views.hint' : 'nav.views.notHere')}</p>
        {!isDefaultModules(mods.state) && (
          <button data-tone="neutral" type="button" onClick={resetModules} className="pz-btn pz-button pz-btn-pill flex items-center gap-1 px-2.5 py-1 text-xs">
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> {t('nav.custom.reset')}
          </button>
        )}
      </div>
    </div>
  );
};
