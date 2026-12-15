import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { monthGrid } from '../hubData';
import { Span, isWide, itemsFor } from '../hubReflow';
import { HubEvent, addEvent, dayKey, dayKeyOf, eventsOn, playedDays, readEvents, removeEvent, saveEvents, updateEvent, upcoming } from '../calendarEvents';
import { CalendarDay } from './CalendarDay';

const upFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const dateOf = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const CalendarWidget: React.FC<{ span: Span; played: number[] }> = ({ span, played }) => {
  const { i18n, t } = useTranslation();
  const lang = i18n.language;
  const now = new Date();
  const today = dayKeyOf(now);
  const [at, setAt] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [events, setEvents] = useState<HubEvent[]>(() => readEvents());
  const [open, setOpen] = useState<string | null>(null);
  const playedSet = useMemo(() => playedDays(played), [played]);
  const weekStart: 0 | 1 = lang.startsWith('en') ? 0 : 1;
  const weeks = monthGrid(at.y, at.m, weekStart);
  const names = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 7 + i + weekStart).toLocaleDateString(lang, { weekday: span === 'full' ? 'short' : 'narrow' }));
  const shift = (d: number) => setAt(({ y, m }) => ({ y: y + Math.floor((m + d) / 12), m: (m + d + 12) % 12 }));
  const keep = (next: HubEvent[]) => {
    setEvents(next);
    saveEvents(next);
  };
  const dayLabel = (key: string, long = true) => upFirst(dateOf(key).toLocaleDateString(lang, long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' }));
  const soon = upcoming(events, today, itemsFor(3, span));

  const month = (
    <div className="flex flex-col gap-2 min-w-0">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => shift(-1)} aria-label={t('hub.calendar.prev')} className="p-1 rounded hover:bg-slate-800 cursor-pointer">
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
        </button>
        <span className="flex-1 text-center text-[13px] font-bold">{upFirst(new Date(at.y, at.m, 1).toLocaleDateString(lang, { month: 'long', year: 'numeric' }))}</span>
        <button type="button" onClick={() => shift(1)} aria-label={t('hub.calendar.next')} className="p-1 rounded hover:bg-slate-800 cursor-pointer">
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      <div className="hub-cal-grid">
        {names.map((n, i) => (
          <span key={i} className="text-slate-500 font-bold">{n}</span>
        ))}
        {weeks.flat().map((d, i) => {
          if (d === null) return <span key={i} />;
          const key = dayKey(at.y, at.m, d);
          const evs = eventsOn(events, key);
          const kinds = [...new Set(evs.map((e) => e.kind))].slice(0, 3);
          const title = [dayLabel(key), ...evs.map((e) => `${e.time ? e.time + ' ' : ''}${e.title}`), playedSet.has(key) ? t('hub.calendar.played') : ''].filter(Boolean).join('\n');
          return (
            <button key={i} type="button" className={`hub-cal-day${key === today ? ' is-today' : ''}${open === key ? ' is-open' : ''}`} onClick={() => setOpen(open === key ? null : key)} title={title} aria-label={title}>
              <span>{d}</span>
              <span className="hub-cal-dots" aria-hidden="true">
                {kinds.map((k) => (
                  <i key={k} data-kind={k} />
                ))}
                {playedSet.has(key) && <i data-kind="played" />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const list = (
    <div className="flex flex-col gap-1.5 min-w-0">
      <span className="pz-quiet text-[11px] font-bold uppercase tracking-wide text-slate-400">{t('hub.calendar.upcoming')}</span>
      {soon.length === 0 && <span className="pz-quiet text-[12px] text-slate-400">{t('hub.calendar.noneSoon')}</span>}
      {soon.map((e) => (
        <button key={e.id} type="button" className="hub-cal-item hub-link text-left" data-kind={e.kind} onClick={() => setOpen(e.date)}>
          <span className="min-w-0 flex-1 flex flex-col">
            <span className="truncate font-bold text-[12.5px]">{e.title}</span>
            <span className="text-[11px] text-slate-400 truncate">
              {dayLabel(e.date, false)}{e.time ? ` · ${e.time}` : ''} · {t(`hub.calendar.kind.${e.kind}`)}
            </span>
          </span>
        </button>
      ))}
    </div>
  );

  return (
    <div className="relative">
      <div className={isWide(span) ? 'hub-split hub-cal-split' : 'flex flex-col gap-3'}>
        {month}
        {isWide(span) ? list : soon.length > 0 && <span className="pz-quiet text-[11px] text-slate-400 truncate">{t('hub.calendar.next1', { title: soon[0].title, day: dayLabel(soon[0].date, false) })}</span>}
      </div>
      {events.length === 0 && <p className="pz-quiet text-[11px] text-slate-400 mt-2">{t('hub.calendar.hint')}</p>}
      {open && (
        <CalendarDay
          key={open}
          date={open}
          label={dayLabel(open)}
          events={eventsOn(events, open)}
          onAdd={(d) => keep(addEvent(events, d))}
          onUpdate={(id, d) => keep(updateEvent(events, id, d))}
          onRemove={(id) => keep(removeEvent(events, id))}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
};
