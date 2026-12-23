import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, Check, Loader2, Pencil, RefreshCw, Trash2, X } from 'lucide-react';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { DiaryView, DoctorMemory } from '../../services/doctorMemory';
import { DiaryLine, diaryLines, latestDiary } from '../../utils/doctorMemory';
import { Button } from '../../theme/ui';
import { cardText } from '../../i18n/backendText';
import { day } from '../../utils/brain';

const SHOWN = 8;

export const DiaryPeek: React.FC<{ paths: StudioPathsUI; nameOf: (id: string) => string }> = ({ paths, nameOf }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <div data-object="diary-peek" className="flex flex-col gap-1.5 px-3">
      {!open && <DoctorDiary paths={paths} nameOf={nameOf} latest={3} />}
      <Button size="sm" kind="quiet" className="self-start" aria-expanded={open} onClick={() => setOpen(!open)}>
        <BookOpen className="w-3.5 h-3.5" aria-hidden="true" /> {t(open ? 'diag.learned.closeDiary' : 'diag.learned.diary')}
      </Button>
      {open && <DoctorDiary paths={paths} nameOf={nameOf} />}
    </div>
  );
};

export const DoctorDiary: React.FC<{ paths: StudioPathsUI; nameOf: (id: string) => string; latest?: number }> = ({ paths, nameOf, latest }) => {
  const { t } = useTranslation();
  const [view, setView] = useState<DiaryView | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [all, setAll] = useState(false);

  const load = useCallback(async (rebuild = false) => {
    setBusy(true);
    setView(await DoctorMemory.diary(paths, rebuild));
    setBusy(false);
  }, [paths]);
  useEffect(() => void load(), [load]);

  const title = (l: { code: string; params: Record<string, string>; title: string }) =>
    cardText({ code: l.code, params: l.params, title: l.title, explanation: '', recommended_action: '' }, 'title');
  const lines = useMemo(() => (view ? diaryLines(view, nameOf, title, t) : null), [view, nameOf, t]);

  const save = async (id: string, text: string | null, deleted: boolean) => {
    if (await DoctorMemory.editDiary(paths, id, text, deleted)) await load();
    setEditing(null);
  };

  const row = (l: DiaryLine) => (
    <li key={l.id} className="group flex items-start gap-2 text-[11.5px] text-slate-300">
      <span className="shrink-0 font-mono text-[10.5px] text-slate-500 mt-px">{day(l.at)}</span>
      {editing?.id === l.id ? (
        <form className="flex-1 flex gap-1" onSubmit={(e) => { e.preventDefault(); void save(l.id, editing.text, false); }}>
          <input autoFocus value={editing.text} onChange={(e) => setEditing({ id: l.id, text: e.target.value })} className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[11.5px] text-slate-100" />
          <button type="submit" aria-label={t('doctorMemory.diary.save')} className="text-emerald-300 cursor-pointer"><Check className="w-3.5 h-3.5" /></button>
          <button type="button" aria-label={t('doctorMemory.diary.cancel')} onClick={() => setEditing(null)} className="text-slate-400 cursor-pointer"><X className="w-3.5 h-3.5" /></button>
        </form>
      ) : (
        <>
          <span className="flex-1 min-w-0">
            {l.text}
            {l.edited && <span className="ml-1 text-[10px] text-slate-500">{t('doctorMemory.diary.edited')}</span>}
          </span>
          <span className="shrink-0 flex gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
            <button type="button" title={t('doctorMemory.diary.edit')} aria-label={t('doctorMemory.diary.edit')} onClick={() => setEditing({ id: l.id, text: l.text })} className="text-slate-500 hover:text-slate-200 cursor-pointer"><Pencil className="w-3 h-3" /></button>
            <button type="button" title={t('doctorMemory.diary.delete')} aria-label={t('doctorMemory.diary.delete')} onClick={() => void save(l.id, null, true)} className="text-slate-500 hover:text-red-300 cursor-pointer"><Trash2 className="w-3 h-3" /></button>
          </span>
        </>
      )}
    </li>
  );

  const lessons = lines?.lessons ?? [];
  const journal = lines?.journal ?? [];
  if (latest) {
    const newest = lines ? latestDiary(lines, latest) : [];
    return newest.length === 0 ? null : (
      <ul data-object="diary-latest" className="flex flex-col gap-1">{newest.map(row)}</ul>
    );
  }
  return (
    <div data-object="doctor-diary" className="pz-card rounded-xl border border-slate-800 bg-slate-900/50 p-4 flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
        <BookOpen className="w-4 h-4 text-sky-300" aria-hidden="true" /> {t('doctorMemory.diary.title')}
        <button type="button" disabled={busy} onClick={() => void load(true)} title={t('doctorMemory.diary.rebuildTitle')} className="ml-auto flex items-center gap-1 text-[11px] font-normal text-slate-400 hover:text-slate-200 cursor-pointer">
          {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />} {t('doctorMemory.diary.rebuild')}
        </button>
      </div>
      {!busy && lessons.length === 0 && journal.length === 0 && <p className="pz-quiet text-[11.5px] text-slate-400">{t('doctorMemory.diary.empty')}</p>}
      {lessons.length > 0 && <ul className="flex flex-col gap-1">{(all ? lessons : lessons.slice(0, SHOWN)).map(row)}</ul>}
      {journal.length > 0 && (
        <>
          <div className="pz-label text-[10.5px] uppercase tracking-wide text-slate-500 mt-1">{t('doctorMemory.diary.journal')}</div>
          <ul className="flex flex-col gap-1">{(all ? journal : journal.slice(0, SHOWN)).map(row)}</ul>
        </>
      )}
      {(lessons.length > SHOWN || journal.length > SHOWN) && (
        <button type="button" onClick={() => setAll(!all)} className="self-start text-[11px] text-slate-500 hover:text-slate-300 cursor-pointer">
          {t(all ? 'doctorMemory.diary.less' : 'doctorMemory.diary.more')}
        </button>
      )}
    </div>
  );
};
