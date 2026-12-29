import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, RefreshCw, Shield } from 'lucide-react';
import { Button } from '../../theme/ui';
import { clearScanFocus, needsReview, pickScan, requestGuardianScan, scanView, subscribeScans, type ScanEntry, type ScanRecord, type ScanTarget } from './GuardianScanStore';
import { scanWords } from './GuardianScanWords';

export { requestGuardianScan } from './GuardianScanStore';
export type { ScanTarget } from './GuardianScanStore';

function useReports(dir:string) {
  const snapshot=()=>scanView(dir);
  return useSyncExternalStore(subscribeScans,snapshot,snapshot);
}

export function GuardianScanButton({userZomboidDir,modId,workshopId,label}:{label?:string} & ScanTarget) {
  const {i18n}=useTranslation();
  const w=scanWords(i18n.language);
  const target={userZomboidDir,modId,workshopId};
  const open=()=>{
    void requestGuardianScan(target,'show');
    window.dispatchEvent(new CustomEvent('pzms:guardian-open',{detail:target}));
  };
  if(!userZomboidDir || !!modId === !!workshopId) return null;
  return <Button size="sm" tone="neutral" onClick={open} title="Studio Guardian"
    className="inline-flex items-center gap-1.5 min-w-0">
    <Shield size={13} aria-hidden="true" className="shrink-0"/>
    <span className="break-words">{w.main[0]}{label && <> · <bdi>{label}</bdi></>}</span>
  </Button>;
}

const byRisk={high:0,medium:1,low:2,info:3};
const fileRules=['java_code','java_unreadable','suspect_name','known_native','executable','script'];
const source={workshop:0,local:1,upload:2};

export function GuardianScanDetails({entry,complete}:{entry:ScanEntry;complete:boolean}) {
  const {i18n,t}=useTranslation();
  const w=scanWords(i18n.language);
  const [,changed,same,prior,capabilities,added,removed,hosts,evidence,,sameCapabilities]=w.report;
  const explain=(id:string)=>w.files[fileRules.indexOf(id)]??t('backendText.fragments.'+id,{defaultValue:id});
  const phrases=(values:string[])=>[...new Set(values.map(explain))].join(' · ');
  const ready=complete && entry.complete;
  const dated=ready && !!entry.baseline;
  const comparison=dated && entry.changed;
  const evidenceRows=[...entry.evidence].sort((a,b)=>byRisk[a.risk]-byRisk[b.risk]);
  return <article className="space-y-1.5 px-3 py-2 break-words">
    <header className="flex flex-wrap items-center gap-2">
      <strong className="text-ink-1"><bdi>{entry.name||entry.id}</bdi></strong>
      <span className="text-ink-3">{w.sources[source[entry.source]]} {entry.workshopId}</span>
      {entry.shadowed && <span className="text-warn-300">{w.sources[3]}</span>}
    </header>
    <div className="flex flex-wrap gap-x-3 text-ink-3">
      <bdi>{entry.id}</bdi>
      <span>{w.status[6]} · {entry.files}</span>
      {ready && <span>{!dated ? w.flags[2] : comparison ? changed : same}</span>}
      {dated && <span>{prior} {new Date(entry.baseline!*1000).toLocaleString(i18n.language)}</span>}
    </div>
    {!entry.complete && <p className="text-warn-300">{w.status[4]}</p>}
    {entry.truncated && <p className="text-warn-300">{w.flags[1]}</p>}
    {comparison && !!entry.added.length && <p><strong className="text-warn-300">{added}</strong> · {phrases(entry.added)}</p>}
    {comparison && !!entry.removed.length && <p>{removed} · {phrases(entry.removed)}</p>}
    {comparison && !entry.added.length && !entry.removed.length && <p>{sameCapabilities}</p>}
    {!!entry.capabilities.length && <p>{capabilities} · {phrases(entry.capabilities)}</p>}
    {!!entry.hosts.length && <p className="break-all">{hosts} · <bdi>{entry.hosts.join(' · ')}</bdi></p>}
    {ready && !entry.evidence.length && !entry.capabilities.length && <p>{w.status[5]}</p>}
    <details>
      <summary className="cursor-pointer text-info">{evidence} · {entry.evidence.length}</summary>
      {entry.hash && <div className="break-all text-ink-3">SHA-256 <code>{entry.hash}</code></div>}
      <ul className="divide-y divide-line-soft">{evidenceRows.map((e,i)=><li key={i} className="py-1">
        <span className={e.risk==='high'?'font-bold text-warn-300':'text-ink-3'}>{w.risks[byRisk[e.risk]]}</span>
        {' · '}{explain(e.capability || e.rule)} · <code className="break-all"><bdi>{e.file}</bdi>{e.line!=null && ':'+e.line}</code>
      </li>)}</ul>
    </details>
  </article>;
}

function label(record:ScanRecord,lang:string) {
  const name=record.result?.mods[0]?.name;
  const id=record.target.modId||record.target.workshopId;
  return [name && name!==id ? name : '',id,new Date(record.at).toLocaleTimeString(lang)].filter(Boolean).join(' · ');
}

export function GuardianScanPanel({userZomboidDir}:{userZomboidDir:string}) {
  const {i18n}=useTranslation();
  const view=useReports(userZomboidDir);
  const w=scanWords(i18n.language);
  const current=view.records.find(r=>r.key===view.active)??view.records[0];
  const flagged=view.records.filter(needsReview);
  const panel=useRef<HTMLElement>(null);
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    if(!view.focus) return;
    setOpen(true);
    const timer=window.setTimeout(()=>{
      panel.current?.focus({preventScroll:true});
      clearScanFocus(userZomboidDir,view.focus);
    },120);
    return ()=>window.clearTimeout(timer);
  },[view.focus,userZomboidDir]);
  if(!current) return null;
  const {status,result}=current;
  const message=status==='ready' ? null : w.status[({loading:0,missing:1,failed:2,busy:3})[status]];
  return <section ref={panel} tabIndex={-1} id="guardian-scan" data-help="health.guardianScan" data-object="guardian-scan" className="min-w-0 rounded-lg border border-line-top p-3 text-xs text-ink-2">
    <header className="flex flex-wrap items-center gap-2">
      <Button size="sm" tone="neutral" className="inline-flex gap-1.5 items-center" aria-expanded={open} onClick={()=>setOpen(!open)}>
        <Shield size={14} aria-hidden="true"/> Guardian · {w.main[2]} ({view.records.length})
        <ChevronDown size={13} className={open?'rotate-180':''} aria-hidden="true"/>
      </Button>
      <bdi className="flex-1 min-w-0 break-all">{label(current,i18n.language)}</bdi>
      {!!flagged.length && <Button tone="neutral" size="sm" className="text-warn-300" onClick={()=>{
        const index=flagged.findIndex(r=>r.key===current.key);
        pickScan(flagged[open?(index+1)%flagged.length:0].target);
        setOpen(true);
      }}>{w.flags[0]} · {flagged.length}</Button>}
      <Button size="sm" tone="neutral" className="inline-flex gap-1.5 items-center" disabled={status==='loading'}
        onClick={()=>{setOpen(true);void requestGuardianScan(current.target,'manual');}}>
        <RefreshCw size={13} aria-hidden="true" className={status==='loading'?'motion-safe:animate-spin':''}/>{w.main[3]}
      </Button>
    </header>
    {message && <p className="mt-2" role="status">{message}</p>}
    {open && <div className="mt-2 space-y-2">
      {view.records.length>1 && <label className="flex flex-wrap items-center gap-2">
        {w.main[6]}
        <select className="pz-input pz-field min-w-0 max-w-full bg-surface-up text-ink-1 p-1" value={current.key}
          onChange={e=>{const chosen=view.records.find(r=>r.key===e.target.value);if(chosen)pickScan(chosen.target);}}>
          {view.records.map(r=><option key={r.key} value={r.key}>{needsReview(r)?'! ':''}{label(r,i18n.language)}</option>)}
        </select>
      </label>}
      <p>{w.main[4]}</p>
      {result && <>
        {!result.complete && !result.mods.some(m=>!m.complete) && <p role="status" className="text-warn-300">{w.status[4]}</p>}
        <div className="max-h-[45vh] overflow-auto rounded border border-line-soft divide-y divide-line-soft" tabIndex={0}>
          {result.mods.map((entry,i)=><GuardianScanDetails entry={entry} complete={result.complete} key={JSON.stringify([current.key,current.at,i])}/>)}
        </div>
        <p className="text-ink-3">{w.main[5]} · {w.report[9]} · {result.mods[0]?.engine}</p>
      </>}
    </div>}
  </section>;
}
