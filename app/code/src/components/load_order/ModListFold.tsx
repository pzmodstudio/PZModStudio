import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, ListChecks, RotateCcw, X } from 'lucide-react';
import { localStore } from '../../services/localStore';
import { menuSubjectProps } from '../common/ContextMenu';
import { useHelpReveal } from '../common/helpPlaces';
import {
  DEFAULT_MOD_LIST_CONTROLS,
  FilterChip,
  MOD_LIST_CONTROLS,
  MOD_LIST_CONTROLS_KEY,
  ModListControls,
  isDefaultControls,
  parseModListControls,
  toggleShown,
} from '../../utils/modListControls';

const controls = localStore<ModListControls>(MOD_LIST_CONTROLS_KEY, parseModListControls, (v) => isDefaultControls(v) && !v.open);
export const useModListControls = () => [controls.use(), controls.set] as const;

/** "More filters": opens the fold below; says how many folded filters are set. */
export const MoreFiltersButton: React.FC<{ count: number; folded: number }> = ({ count, folded }) => {
  const { t } = useTranslation();
  const [s, save] = useModListControls();
  // A help reference to a control kept here opens the fold.
  useHelpReveal('MOD_LIST', (sub) => sub === 'moreFilters' && !s.open && save({ ...s, open: true }));
  if (folded === 0) return null;
  return (
    <button data-tone="neutral"
      type="button"
      onClick={() => save({ ...s, open: !s.open })}
      data-help="modlist.more"
      aria-expanded={s.open}
      title={t('modList.fold.title')}
      className={`pz-btn flex items-center gap-1 px-2 py-1 rounded-md border text-xs cursor-pointer ${s.open ? 'border-emerald-700/70 bg-emerald-950/40 text-emerald-200' : 'border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'}`}
    >
      {s.open ? <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" /> : <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />}
      {t('modList.fold.more')}
      {count > 0 && <span className="pz-chip ml-0.5 px-1.5 bg-amber-500/25 text-amber-200 text-[10px] font-bold">{count}</span>}
    </button>
  );
};

/** The small checklist: which controls stay in the toolbar. */
export const ControlsChecklist: React.FC = () => {
  const { t } = useTranslation();
  const [s, save] = useModListControls();
  const [open, setOpen] = useState<{ top: number; left: number } | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  const toggle = (el: HTMLElement) => {
    if (open) return setOpen(null);
    const r = el.getBoundingClientRect();
    setOpen({ top: r.bottom + 4, left: Math.max(8, Math.min(r.right - 256, window.innerWidth - 264)) });
  };
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && !panel.current?.contains(e.target as Node) && setOpen(null);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null);
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button data-tone="neutral"
        type="button"
        onClick={(e) => toggle(e.currentTarget)}
        data-help="modlist.controls"
        aria-expanded={!!open}
        aria-haspopup="dialog"
        aria-label={t('modList.fold.choose')}
        title={t('modList.fold.choose')}
        className="pz-btn pz-btn-icon p-1.5 border border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
      >
        <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      {open && createPortal(
        <div ref={panel} role="dialog" aria-label={t('modList.fold.choose')} style={open} className="pz-menu pz-float fixed z-[60] w-64 p-3 space-y-2 bg-slate-900 border border-slate-700 shadow-2xl text-xs">
          <div className="font-bold text-slate-200">{t('modList.fold.choose')}</div>
          <p className="pz-quiet text-[11px] text-slate-400">{t('modList.fold.chooseHint')}</p>
          <div className="space-y-1 max-h-[50vh] overflow-y-auto">
            {MOD_LIST_CONTROLS.map((c) => (
              <label key={c} className="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input type="checkbox" checked={s.shown.includes(c)} onChange={(e) => save(toggleShown(s, c, e.target.checked))} className="accent-emerald-500" />
                {t(`modList.fold.controls.${c}`)}
              </label>
            ))}
          </div>
          <button data-tone="neutral"
            type="button"
            disabled={isDefaultControls(s)}
            onClick={() => save({ ...DEFAULT_MOD_LIST_CONTROLS, open: s.open })}
            className="pz-btn w-full flex items-center justify-center gap-1 px-2 py-1 rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> {t('modList.fold.reset')}
          </button>
        </div>,
        document.body,
      )}
    </div>
  );
};

/** Filters set on folded controls: a chip each, × clears it. */
export const FilterChips: React.FC<{ chips: FilterChip[]; valueText: (c: FilterChip) => string; onClear: (c: FilterChip) => void }> = ({ chips, valueText, onClear }) => {
  const { t } = useTranslation();
  if (chips.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 mb-2" aria-label={t('modList.fold.chipsLabel')} role="list">
      <span className="pz-quiet text-[11px] text-slate-500">{t('modList.fold.chipsLabel')}</span>
      {chips.map((c) => {
        const text = valueText(c);
        // Sort and group options already say what they are ("Group: author").
        const own = c.control === 'sort' || c.control === 'groupBy';
        const name = c.control === 'stateTabs' || c.control === 'moreTabs' ? t('modList.fold.tab') : t(`modList.fold.controls.${c.control}`);
        return (
          <span key={c.control} role="listitem" className="flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-full border border-amber-600/50 bg-amber-950/40 text-[11px] text-amber-100"
            {...menuSubjectProps('filter', own ? text : `${name}${text ? `: ${text}` : ''}`, () => [
              { label: t('contextMenu.option.reset.filter'), icon: RotateCcw, onSelect: () => onClear(c) },
            ])}>
            <span>
              {!own && name}
              {text && <b className="font-semibold">{own ? text : `: ${text}`}</b>}
            </span>
            <button data-tone="neutral" type="button" onClick={() => onClear(c)} aria-label={t('modList.fold.clearChip', { name })} className="pz-btn pz-btn-icon p-0.5 rounded-full hover:bg-amber-800/50 cursor-pointer">
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          </span>
        );
      })}
    </div>
  );
};
