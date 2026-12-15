import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { calculate } from '../hubData';
import { Span, isWide, itemsFor } from '../hubReflow';

const NOTES_KEY = 'pz_hub_notes';

const readNotes = () => {
  try {
    return localStorage.getItem(NOTES_KEY) ?? '';
  } catch {
    return '';
  }
};
const saveNotes = (v: string) => {
  try {
    localStorage.setItem(NOTES_KEY, v);
  } catch {
    return;
  }
};

export const NotesWidget: React.FC = () => {
  const { t } = useTranslation();
  const [first] = useState(readNotes);
  const box = useRef<HTMLTextAreaElement | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const flush = () => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    if (box.current) saveNotes(box.current.value);
  };
  useEffect(() => () => {
    if (timer.current !== undefined) flush();
  }, []);
  const later = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 600);
  };
  return (
    <textarea
      ref={box}
      defaultValue={first}
      onInput={later}
      onBlur={() => timer.current !== undefined && flush()}
      placeholder={t('hub.notes.placeholder')}
      aria-label={t('hub.notes.title')}
      spellCheck={false}
      className="hub-notes w-full min-h-[110px] resize-y bg-transparent text-[13px] leading-relaxed outline-none select-text placeholder:text-slate-500"
    />
  );
};

/** A line to calculate (memory per item, a server's slots...), with the last answers. */
export const CalculatorWidget: React.FC<{ span: Span }> = ({ span }) => {
  const { t, i18n } = useTranslation();
  const [line, setLine] = useState('');
  const [past, setPast] = useState<string[]>([]);
  const result = calculate(line);
  const fmt = (n: number) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 6 }).format(n);
  return (
    <form
      className={isWide(span) ? 'hub-split' : 'flex flex-col gap-2'}
      onSubmit={(e) => {
        e.preventDefault();
        if (result === null) return;
        setPast((p) => [`${line} = ${fmt(result)}`, ...p].slice(0, itemsFor(3, span)));
        setLine(String(result));
      }}
    >
      <div className="flex flex-col gap-2">
        <input
          value={line}
          onChange={(e) => setLine(e.target.value)}
          placeholder="12 * 4 + 7"
          aria-label={t('hub.calculator.title')}
          className="pz-input pz-field px-3 py-2 text-[15px] font-mono select-text"
        />
        <div className="pz-number text-right font-mono text-xl font-bold min-h-[28px]">{line && (result === null ? <span className="pz-quiet text-xs text-slate-500">{t('hub.calculator.invalid')}</span> : fmt(result))}</div>
      </div>
      <div className="flex flex-col">
        {past.map((p, i) => (
          <div key={i} className="text-right font-mono text-[11px] text-slate-500 select-text">
            {p}
          </div>
        ))}
      </div>
    </form>
  );
};
