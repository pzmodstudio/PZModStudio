import React, { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { CHIP_MAX, ROW_MAX, splitShown } from './condense';

/**
 * Short, scannable windows: a headline per part, the long text folded under "Details", lists of
 * mods as chips with "+N more". The same pieces in every window, so each reads the same way.
 */

const moreBtn = 'text-[10.5px] text-sky-300 hover:text-sky-200 cursor-pointer';

/** "+N more" / "Show fewer". */
const MoreToggle: React.FC<{ hidden: number; open: boolean; onToggle: () => void }> = ({ hidden, open, onToggle }) => {
  const { t } = useTranslation();
  if (!open && hidden === 0) return null;
  return (
    <button type="button" onClick={onToggle} aria-expanded={open} className={moreBtn}>
      {open ? t('condense.less') : t('condense.more', { count: hidden })}
    </button>
  );
};

export interface ChipItem {
  key: string;
  label: string;
  /** The full name, or the mod id, on hover. */
  title?: string;
  onClick?: () => void;
}

/** Mod names as small chips, the first `max` shown, "+N more" for the rest. */
export const ChipList: React.FC<{ items: ChipItem[]; max?: number; className?: string; chipClass?: string }> = ({ items, max = CHIP_MAX, className = '', chipClass = 'border-slate-700 text-slate-200' }) => {
  const [open, setOpen] = useState(false);
  const { shown, hidden } = splitShown(items, max, open);
  if (items.length === 0) return null;
  const cls = `max-w-[16rem] truncate px-1.5 py-px rounded border text-[10.5px] ${chipClass}`;
  return (
    <div className={`flex flex-wrap items-center gap-1 ${className}`}>
      {shown.map((c) =>
        c.onClick ? (
          <button key={c.key} type="button" onClick={c.onClick} title={c.title ?? c.label} className={`${cls} hover:bg-slate-800 cursor-pointer`}>
            {c.label}
          </button>
        ) : (
          <span key={c.key} title={c.title ?? c.label} className={cls}>
            {c.label}
          </span>
        ),
      )}
      <MoreToggle hidden={hidden} open={open} onToggle={() => setOpen((o) => !o)} />
    </div>
  );
};

/** Lines one under the other, the first `max` shown, "+N more" for the rest. */
export const ShortList: React.FC<{ children: React.ReactNode[]; max?: number; className?: string }> = ({ children, max = ROW_MAX, className = '' }) => {
  const [open, setOpen] = useState(false);
  const { shown, hidden } = splitShown(children, max, open);
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      {shown}
      <div>
        <MoreToggle hidden={hidden} open={open} onToggle={() => setOpen((o) => !o)} />
      </div>
    </div>
  );
};

/** "Details": the long part of something, closed until asked for. */
export const Fold: React.FC<{ children: React.ReactNode; label?: string; defaultOpen?: boolean; className?: string }> = ({ children, label, defaultOpen = false, className = '' }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(defaultOpen);
  const Icon = open ? ChevronDown : ChevronRight;
  return (
    <div className={className}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="inline-flex items-center gap-0.5 text-[10.5px] text-slate-400 hover:text-slate-200 cursor-pointer">
        <Icon className="w-3 h-3" aria-hidden="true" />
        {label ?? (open ? t('condense.hideDetails') : t('condense.details'))}
      </button>
      {open && <div className="mt-1 flex flex-col gap-1">{children}</div>}
    </div>
  );
};

/** Prose held to `lines` lines (2 by default); "More" opens it when it is longer. */
export const Clamp: React.FC<{ children: React.ReactNode; lines?: 1 | 2 | 3; className?: string }> = ({ children, lines = 2, className = '' }) => {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && !open) setLong(el.scrollHeight > el.clientHeight + 1);
  }, [children, open]);
  const clamp = lines === 1 ? 'line-clamp-1' : lines === 3 ? 'line-clamp-3' : 'line-clamp-2';
  return (
    <div className={className}>
      <div ref={ref} className={open ? '' : clamp}>
        {children}
      </div>
      {(long || open) && (
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={moreBtn}>
          {open ? t('condense.readLess') : t('condense.readMore')}
        </button>
      )}
    </div>
  );
};

/** A tall block (a Workshop description) held to `max` px; "More" shows the whole. */
export const HeightFold: React.FC<{ children: React.ReactNode; max?: number }> = ({ children, max = 260 }) => {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const check = () => setLong(el.scrollHeight > max + 40);
    check();
    // Pictures load late and make it taller.
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check);
    ro?.observe(el.firstElementChild ?? el);
    return () => ro?.disconnect();
  }, [children, open, max]);
  const folded = long && !open;
  return (
    <div>
      <div ref={ref} style={folded ? { maxHeight: max, overflow: 'hidden', maskImage: 'linear-gradient(to bottom, black 75%, transparent)' } : undefined}>
        <div>{children}</div>
      </div>
      {long && (
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={moreBtn}>
          {open ? t('condense.readLess') : t('condense.readMore')}
        </button>
      )}
    </div>
  );
};
