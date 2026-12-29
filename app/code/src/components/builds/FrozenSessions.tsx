import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { invoke } from '@tauri-apps/api/core';
import { HardDrive, Snowflake } from 'lucide-react';
import type { DiskReport, StudioPathsUI } from '../../types';
import { TauriService } from '../../services/tauri';
import { formatBytes } from '../../utils/bytes';
import { issueText } from '../../i18n/backendText';
import { ask } from '../common/ask';
import { reviewJava } from '../common/javaReview';
import { openWikiPage } from '../../wiki/wikiEvents';
import { openStudioCopies } from '../../services/studioCopies';
import { GameBuildsView, LAUNCHED_EVENT, SAVED_KEY } from './gameBuilds';

type Space = { free: number; total: number; path: string };
type Session = { game: string; dir: string; space: Space; record: {
  id: string; parent: string; profile: string; version: string; ids: string[]; bytes: number; saves: string[]; launched: boolean; returned: string[];
} };
type Report = { rows: Session[]; places: [string, Space][] };
type Plan = { profile: string; mods: number; version: string; bytes: number; mod_bytes: number; save_bytes: number; saves: string[]; changes: string[]; issues: Parameters<typeof issueText>[0][]; space: Space; parent: string; stamp: string; different: string[] };
const btn = 'pz-btn pz-pill-s border border-line-hi rounded px-2 py-1 text-xs hover:bg-surface-hi disabled:opacity-50';
const transfer = (cancel = false) => invoke<[boolean, number, number, number, number]>('frozen_transfer_cmd', { cancel });

export function FrozenSessions({ paths, view, close, section }: { paths: StudioPathsUI; view: GameBuildsView; close: () => void; section: string }) {
  const { t } = useTranslation();
  const [report, setReport] = useState<Report>();
  const [disk, setDisk] = useState<DiskReport>();
  const [measured, setMeasured] = useState('');
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<number | null>(null);
  const [game, setGame] = useState('');
  const [progress, setProgress] = useState([0,0]);
  const [plan, setPlan] = useState<Plan & {outside:Record<string,string[]>}>();
  const [note, setNote] = useState('');
  const [failure, setFailure] = useState('');
  const [expanded, setExpanded] = useState(false);
  const list = useCallback(() => invoke<Report>('frozen_sessions_cmd', { paths, action: 'list' }).then(setReport), [paths]);
  useEffect(() => { void list().catch(() => setFailure('io')); }, [list, view.frozen.length]);
  useEffect(() => {
    let active = false;
    const timer = window.setInterval(() => void transfer().then(([copying, done, size, files, count]) => {
      if (copying) setProgress([done,size,files,count]);
      if (active && !copying) { setProgress([0,0]); void list().catch(() => setFailure('io')); }
      active = copying;
    }).catch(() => undefined), 1500);
    return () => window.clearInterval(timer);
  }, [list]);
  const run = async (job: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setProgress([0,0]); setNote(''); setFailure('');
    try { await job(); }
    catch (error) { setFailure(String(error)); }
    finally { setBusy(false); }
  };
  const act = <T,>(action: string, build: string, id = '', extra = {}) => invoke<T>('frozen_sessions_cmd', { paths, action, game: build, id, ...extra });
  const preview = (dir: string, id = '') => run(async () => {
    setPlan(undefined); setGame(dir);
    setPlan(await act<Plan & {outside:Record<string,string[]>}>('plan',dir,id));
  });
  const start = (row: Session) => run(async () => {
    const ids = row.record.ids;
    if (ids.some(i => /(^|[\\/])ZombieBuddy$/i.test(i)) && !(await reviewJava({ paths: { ...paths, user_zomboid_dir:row.dir, workshop_dir:row.dir+'/no-workshop' }, ids }))) return;
    await act('launch', row.game, row.record.id);
    window.dispatchEvent(new Event(LAUNCHED_EVENT));
    close();
  });
  const restore = (row: Session, save: string) => run(async () => {
    if (!(await ask({ title:t('fz.restore'), body:t('fz.confirm',{save}), confirm:t('fz.restore'), danger:true }))) return;
    const path = await act<string>('return',row.game,row.record.id,{save});
    localStorage.setItem(SAVED_KEY, 'steam');
    window.dispatchEvent(new Event('pz-stable-picked'));
    setNote(t('fz.done',{path}));
    await list();
  });
  const places = new Map<string, [string, Space][]>();
  for (const pair of report?.places ?? []) {
    const key = pair[1].path.match(/^[A-Za-z]:/)?.[0].toUpperCase() ?? pair[1].path;
    places.set(key,[...(places.get(key) ?? []),pair]);
  }
  const [code,...detail] = failure.split(':');
  const rows = report?.rows ?? [];
  return <section className="space-y-2 text-xs text-ink rounded-lg border border-line p-3 bg-surface">
    {section === 'space' && <>
    <div data-part="space" className="flex flex-wrap items-center gap-2">
      <HardDrive size={16}/><strong>{t('fz.space')}</strong>
      <button data-tone="neutral" type="button" className={btn} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? '−' : '+'} {t('fz.details')}</button>
      <button data-tone="neutral" type="button" className={btn} disabled={busy} onClick={() => void run(list)}>{t('fz.refresh')}</button>
    </div>
    {[...places.entries()].map(([key,group]) => {
      const { total, free } = group[0][1];
      return <div key={key}>
        <div className="flex justify-between gap-2"><strong>{key}</strong><span className={free < total * .15 ? 'text-warn' : 'text-good'}>{total ? t('fz.free',{free:formatBytes(free),total:formatBytes(total)}) : '—'}</span></div>
        {!!total && <progress className="w-full h-1.5" value={total-free} max={total}/>}
        {expanded && group.map(([kind,s]) => <p key={kind} className="break-all text-ink-3">{t('fz.'+kind)} · {s.path}</p>)}
      </div>;
    })}
    <div className="space-y-2">
      {expanded && view.frozen.map(f => <div key={f.dir} className="break-all">{f.version} · {formatBytes(f.total_bytes-f.linked_bytes)} · {t('fz.shared',{size:formatBytes(f.linked_bytes)})} · {f.dir}</div>)}
      <div className="flex gap-2 flex-wrap">
        <button data-tone="neutral" type="button" className={btn} disabled={busy} onClick={() => void run(async()=>{ setDisk(await TauriService.diskReport(paths));setMeasured(new Date().toLocaleString());await list(); })}>{t('fz.measure')}</button>
        <button data-tone="neutral" type="button" className={btn} disabled={busy} onClick={() => { close(); openStudioCopies(); }}>{t('fz.copies')}</button>
      </div>
      {disk && <div className="max-h-52 overflow-y-auto"><p>{measured} · {t('fz.logical')}</p>
        {[...disk.folders].sort((a,b)=>b.bytes-a.bytes).map(f => <div key={f.path} className="border-b border-line py-1 break-all"><strong>{formatBytes(f.bytes)}</strong> · {f.path}</div>)}
      </div>}
    </div>
    </>}
    {section === 'sessions' && <>
    <div data-part="sessions" className="flex gap-2 flex-wrap items-center pt-2"><Snowflake size={16}/><strong>{t('fz.title')}</strong>
      <button data-tone="neutral" type="button" className={btn} onClick={() => setStep(step === null ? 0 : null)}>{t('fz.tour')}</button>
      <button data-tone="neutral" type="button" className={btn} onClick={() => { close(); openWikiPage('frozen-workflow'); }}>{t('javaReview.guide')}</button>
    </div>
    {step !== null && <div className="p-2 rounded bg-surface-hi space-y-2"><p>{step+1}/4 · {t('fz.step'+step)}</p>
      <button data-tone="neutral" type="button" className={btn} disabled={!step} onClick={()=>setStep(step-1)}>←</button>
      <button data-tone="neutral" type="button" className={btn} onClick={()=>setStep(step===3?null:step+1)}>{step===3?t('javaReview.close'):'→'}</button>
    </div>}
    <p className="text-ink-3">{t('fz.intro')}</p>
    {!view.frozen.length && <p className="text-warn">{t('fz.first')}</p>}
    {view.frozen.map(f=><div key={f.dir}>
      <button data-tone="neutral" type="button" className={btn} disabled={busy} title={f.dir} onClick={()=>void preview(f.dir)}>{t('fz.plan')} · {f.version}</button>
    </div>)}
    {plan && <div className="space-y-2 p-2 rounded border border-line-hi">
      <p className="font-bold">{plan.profile} · {plan.version} · {plan.mods} mods · {formatBytes(plan.bytes)}</p>
      <p>{t('fz.cost',{mods:formatBytes(plan.mod_bytes),saves:formatBytes(plan.save_bytes),free:formatBytes(plan.space.free)})}</p>
      <p className="break-all">{plan.space.path}</p>
      {!!plan.different?.length && <p className="text-warn">{t('fz.different')} · {plan.different.join(', ')}</p>}
      {Object.entries(plan.outside ?? {}).map(([name,missing])=><details key={name} className="text-warn break-words">
        <summary>{name} · {t('fz.err.missing')} ({missing.length})</summary>{missing.join(', ')}
      </details>)}
      {plan.changes.length>0 && <details><summary>{t('fz.changes')} ({plan.changes.length})</summary>{plan.changes.join(', ')}</details>}
      {!!plan.issues.length && <details className="text-warn"><summary>{t('fz.issues')} ({plan.issues.length})</summary>
        {plan.issues.map((i,n)=><p key={n}>{issueText(i)}</p>)}</details>}
      <button data-tone="neutral" type="button" className={btn} disabled={busy || plan.bytes+1073741824>plan.space.free} onClick={()=>void run(async()=>{
        await act('create',game,plan.parent,{stamp:plan.stamp}); setPlan(undefined); await list();setNote(t('fz.ready'));
      })}>{t(plan.parent?'fz.createTrial':'fz.create')}</button>
      <button data-tone="neutral" type="button" disabled={busy} className={btn} onClick={()=>setPlan(undefined)}>{t('javaReview.close')}</button>
    </div>}
    </>}
    <div aria-live="polite">{(busy || progress[1]>0) && <div><p>{t('fz.busy')}</p>{progress[1]>0 && <>
      <p>{t('fz.files')} · {progress[2]?.toLocaleString()} / {progress[3]?.toLocaleString()}</p>
      <progress className="w-full" value={progress[0]} max={progress[1]}/>
      {formatBytes(progress[0])} / {formatBytes(progress[1])} <button data-tone="danger" type="button" className={btn} onClick={()=>void transfer(true)}>{t('fz.cancel')}</button></>}</div>}
      {failure && <p className="text-warn break-words">{t('fz.err.'+code,{defaultValue:t('fz.err.io')})} {detail.join(':')}</p>}
      {note && <p className="text-good break-all">{note}</p>}
    </div>
    {section === 'sessions' && [...rows].sort((a,b)=>b.record.id.localeCompare(a.record.id)).map(row=>{
      const r=row.record;
      return <div key={r.id} className="rounded bg-surface-up p-2 space-y-2 break-words">
        <strong>{t(r.parent?'fz.trial':'fz.frozen')} · {r.version} · {r.profile} · {new Date(+r.id).toLocaleString()}</strong>
        <p>{r.ids.length} mods · {t('fz.initial')} {formatBytes(r.bytes)} · {t('fz.saves')} {r.saves.length}</p>
        <details><summary className="text-ink-3 cursor-pointer">{t('fz.details')}</summary>
          <p className="text-ink-3 break-all">{row.dir}</p>
        </details>
        <div className="flex flex-wrap gap-2">
          <button data-tone="go" type="button" disabled={busy} className={btn} onClick={()=>void start(row)}>{t(r.parent?'fz.try':'fz.play')}</button>
          {!r.parent && <button data-tone="neutral" type="button" disabled={busy} className={btn} onClick={()=>void preview(row.game,r.id)}>{t('fz.compare')}</button>}
          {!rows.some(other=>other.record.parent===r.id) && <button data-tone="neutral" type="button" disabled={busy} className={btn} onClick={()=>void run(async()=>{
            if(await ask({title:t('fz.recycle'),body:t('fz.remove',{path:row.dir}),danger:true,confirm:t('fz.recycle')})){await act('recycle',row.game,r.id);await list();}
          })}>{t('fz.recycle')}</button>}
        </div>
        {r.parent && r.launched && r.saves.map(s=><button key={s} type="button" className={btn} disabled={busy} onClick={()=>void restore(row,s)}>{t('fz.restore')} · {s}</button>)}
        {r.returned.map(path=><p key={path} className="text-good break-all">{path}</p>)}
      </div>;
    })}
  </section>;
}

