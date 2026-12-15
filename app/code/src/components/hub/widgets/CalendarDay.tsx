import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Trash2, X } from 'lucide-react';
import { Button } from '../../../theme/ui';
import { EVENT_KINDS, EventDraft, EventKind, HubEvent } from '../calendarEvents';

interface Props {
  date: string;
  label: string;
  events: HubEvent[];
  onAdd: (d: EventDraft) => void;
  onUpdate: (id: string, d: EventDraft) => void;
  onRemove: (id: string) => void;
  onClose: () => void;
}

const blank = (date: string): EventDraft => ({ date, title: '', kind: 'modding' });

export const CalendarDay: React.FC<Props> = ({ date, label, events, onAdd, onUpdate, onRemove, onClose }) => {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<string | null>(events.length ? null : 'new');
  const [draft, setDraft] = useState<EventDraft>(blank(date));
  const ref = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const out = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onClose();
    window.addEventListener('keydown', esc);
    window.addEventListener('mousedown', out);
    return () => {
      window.removeEventListener('keydown', esc);
      window.removeEventListener('mousedown', out);
    };
  }, [onClose]);

  useEffect(() => {
    if (editing) titleRef.current?.focus();
  }, [editing]);

  const edit = (e: HubEvent | null) => {
    setDraft(e ? { date: e.date, title: e.title, kind: e.kind, time: e.time, note: e.note } : blank(date));
    setEditing(e ? e.id : 'new');
  };
  const save = () => {
    if (!draft.title.trim()) return;
    if (editing === 'new') onAdd(draft);
    else if (editing) onUpdate(editing, draft);
    setEditing(null);
  };
  const set = (part: Partial<EventDraft>) => setDraft((d) => ({ ...d, ...part }));

  return (
    <div ref={ref} className="pz-menu hub-pop hub-cal-pop" role="dialog" aria-label={label} onMouseDown={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-2">
        <b className="flex-1 text-[12px]">{label}</b>
        <button type="button" onClick={onClose} aria-label={t('hub.calendar.close')} className="p-0.5 rounded cursor-pointer opacity-70 hover:opacity-100">
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
      {!editing && (
        <>
          {events.length === 0 && <span className="pz-quiet text-[11px] opacity-70">{t('hub.calendar.empty')}</span>}
          <ul className="flex flex-col gap-1.5">
            {events.map((e) => (
              <li key={e.id} className="hub-cal-item" data-kind={e.kind}>
                <span className="min-w-0 flex-1 flex flex-col">
                  <span className="truncate font-bold">{e.time ? `${e.time} · ` : ''}{e.title}</span>
                  <span className="text-[10.5px] opacity-70 truncate">{t(`hub.calendar.kind.${e.kind}`)}{e.note ? ` · ${e.note}` : ''}</span>
                </span>
                <button type="button" onClick={() => edit(e)} aria-label={t('hub.calendar.edit')} title={t('hub.calendar.edit')} className="p-1 rounded cursor-pointer opacity-70 hover:opacity-100">
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => onRemove(e.id)} aria-label={t('hub.calendar.remove')} title={t('hub.calendar.remove')} className="p-1 rounded cursor-pointer opacity-70 hover:opacity-100">
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <Button size="sm" onClick={() => edit(null)}>{t('hub.calendar.add')}</Button>
        </>
      )}
      {editing && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <label>
            {t('hub.calendar.what')}
            <input ref={titleRef} className="pz-input pz-field px-2 py-1 text-xs select-text" value={draft.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} />
          </label>
          <div className="flex gap-2">
            <label className="flex-1">
              {t('hub.calendar.time')}
              <input type="time" className="pz-input pz-field px-2 py-1 text-xs" value={draft.time ?? ''} onChange={(e) => set({ time: e.target.value || undefined })} />
            </label>
            <label className="flex-1">
              {t('hub.calendar.kindLabel')}
              <select className="pz-input pz-field px-2 py-1 text-xs" value={draft.kind} onChange={(e) => set({ kind: e.target.value as EventKind })}>
                {EVENT_KINDS.map((k) => (
                  <option key={k} value={k}>{t(`hub.calendar.kind.${k}`)}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            {t('hub.calendar.note')}
            <textarea className="pz-input pz-field px-2 py-1 text-xs resize-y select-text" rows={2} maxLength={600} value={draft.note ?? ''} onChange={(e) => set({ note: e.target.value })} />
          </label>
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" type="submit" disabled={!draft.title.trim()}>{t('hub.calendar.save')}</Button>
            <Button size="sm" kind="quiet" onClick={() => (events.length ? setEditing(null) : onClose())}>{t('hub.calendar.cancel')}</Button>
          </div>
        </form>
      )}
    </div>
  );
};
