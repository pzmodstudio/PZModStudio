import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { calculate, monthGrid } from '../hubData';

const NOTES_KEY = 'pz_hub_notes';

/** Plain text the player keeps on this PC; saved as it is typed. */
export const NotesWidget: React.FC = () => {
  const { t } = useTranslation();
  const [text, setText] = useState(() => {
    try {
      return localStorage.getItem(NOTES_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const timer = useRef<number | undefined>(undefined);
  const change = (v: string) => {
    setText(v);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      try {
        localStorage.setItem(NOTES_KEY, v);
      } catch {
        // the session keeps it
      }
    }, 300);
  };
  return (
    <textarea
      value={text}
      onChange={(e) => change(e.target.value)}
      placeholder={t('hub.notes.placeholder')}
      aria-label={t('hub.notes.title')}
      className="w-full min-h-[110px] resize-y bg-transparent text-[13px] leading-relaxed outline-none select-text placeholder:text-slate-500"
    />
  );
};

const upFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** This month, today marked; arrows to look at others. */
export const CalendarWidget: React.FC = () => {
  const { i18n, t } = useTranslation();
  const now = new Date();
  const [at, setAt] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const weekStart: 0 | 1 = i18n.language.startsWith('en') ? 0 : 1;
  const weeks = monthGrid(at.y, at.m, weekStart);
  const lang = i18n.language;
  const names = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 7 + i + weekStart).toLocaleDateString(lang, { weekday: 'narrow' }));
  const shift = (d: number) => setAt(({ y, m }) => ({ y: y + Math.floor((m + d) / 12), m: (m + d + 12) % 12 }));
  const isToday = (d: number | null) => d === now.getDate() && at.m === now.getMonth() && at.y === now.getFullYear();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => shift(-1)} aria-label={t('hub.calendar.prev')} className="p-1 rounded hover:bg-slate-800 cursor-pointer">
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
        </button>
        <span className="flex-1 text-center text-[13px] font-bold">{upFirst(new Date(at.y, at.m, 1).toLocaleDateString(lang, { month: 'long', year: 'numeric' }))}</span>
        <button type="button" onClick={() => shift(1)} aria-label={t('hub.calendar.next')} className="p-1 rounded hover:bg-slate-800 cursor-pointer">
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center text-[11.5px] tabular-nums">
        {names.map((n, i) => (
          <span key={i} className="text-slate-500 font-bold">
            {n}
          </span>
        ))}
        {weeks.flat().map((d, i) => (
          <span key={i} className={`py-0.5 rounded ${isToday(d) ? 'bg-amber-500 text-[#2a1f05] font-bold' : ''}`}>
            {d ?? ''}
          </span>
        ))}
      </div>
    </div>
  );
};

/** A line to calculate (memory per item, a server's slots...), with the last answers. */
export const CalculatorWidget: React.FC = () => {
  const { t, i18n } = useTranslation();
  const [line, setLine] = useState('');
  const [past, setPast] = useState<string[]>([]);
  const result = calculate(line);
  const fmt = (n: number) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 6 }).format(n);
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (result === null) return;
        setPast((p) => [`${line} = ${fmt(result)}`, ...p].slice(0, 3));
        setLine(String(result));
      }}
    >
      <input
        value={line}
        onChange={(e) => setLine(e.target.value)}
        placeholder="12 * 4 + 7"
        aria-label={t('hub.calculator.title')}
        className="pz-input px-3 py-2 text-[15px] font-mono select-text"
      />
      <div className="text-right font-mono text-xl font-bold min-h-[28px]">{line && (result === null ? <span className="text-xs text-slate-500">{t('hub.calculator.invalid')}</span> : fmt(result))}</div>
      {past.map((p, i) => (
        <div key={i} className="text-right font-mono text-[11px] text-slate-500 select-text">
          {p}
        </div>
      ))}
    </form>
  );
};
