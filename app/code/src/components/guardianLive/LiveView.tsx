import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Activity, ArrowRight, Bookmark, ChevronDown, CircleAlert, Clock3, Files, History, Network, Scissors, Shield, Trash2 } from 'lucide-react';
import { Button } from '../../theme/ui';
import { liveActions, useGuardianLive, type LiveEvent, type LiveState } from './live';
import { liveWords } from './liveWords';
import './liveView.css';

const errors = ['lua_error','java_error','zb_excluded','zb_path'] as const;
const kinds = [...errors,'stall'] as const;
const contextKinds = new Set(['inventory','loot','item_menu','world_menu','map','pause','vehicle','play','menu','world','mark','start']);
export function beforeError(events:LiveEvent[], index:number) {
  const recent:LiveEvent[]=[];
  for(let i=index-1;i>=0 && recent.length<5;i--){
    const event=events[i];
    const elapsed=events[index].at-event.at;
    if(event.kind==='gap' || event.kind==='stop' || elapsed>20000+(events[index].duration??0) || elapsed<0) break;
    if(contextKinds.has(event.kind)) recent.unshift(event);
    if(event.kind==='start'||event.kind==='menu'||event.kind==='world') break;
  }
  return recent;
}
const counts = (events: LiveEvent[]) => kinds.map(kind => ({
  kind, count:events.reduce((n,e) => n + (e.kind === kind ? e.count : 0),0),
})).filter(x => x.count > 0);

function useWords(){
  const { i18n } = useTranslation();
  const language = i18n.language || 'en';
  return { w:liveWords(language), language };
}

function Signals({ state }: {state:LiveState}) {
  const {w} = useWords();
  return <>
    <span role="status" className={state.status === 'running' ? 'text-good-300' : state.status === 'error' || state.status === 'multiple' ? 'text-warn-300' : 'text-ink-2'}>{w.status[state.status]}</span>
    {counts(state.events).map(({kind,count}) => <span className="gl-counter text-warn-300" key={kind}>{w.event[kind]} <b>{count}</b></span>)}
    {(state.partial || state.storageError) && <span role="alert" className="text-warn-300">{w.partial}</span>}
  </>;
}

function Timeline({events}:{events:LiveEvent[]}) {
  const {w,language}=useWords();
  const format = new Intl.DateTimeFormat(language,{hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  if(!events.length) return <p className="p-4 text-ink-3">{w.empty}</p>;
  return <ol className="gl-timeline">
    {[...events].reverse().map(({at,kind,count,duration},index) => {
      const delayed = kind==='stall'||kind==='stall_wait';
      const fault = kinds.some(k=>k===kind) || kind==='gap'||delayed;
      const context = fault && kind!=='gap' ? beforeError(events,events.length-index-1) : null;
      const Icon = fault ? CircleAlert : kind==='mark' ? Bookmark : kind==='network' ? Network : kind.endsWith('_files') ? Files : Activity;
      return <li key={events.length-index} className={fault ? 'text-warn-300' : kind==='mark' ? 'text-info-300 font-bold' : 'text-ink-2'}>
        <time dateTime={new Date(at).toISOString()} title={new Date(at).toLocaleString(language)}>{format.format(at)}</time>
        <Icon size={14} aria-hidden="true" />
        <span>{w.event[kind]}{delayed && duration ? ' · '+(duration/1000).toLocaleString(language,{maximumFractionDigits:1})+' s' : ''}</span>
        {(count>1 || kind==='network' || kind.endsWith('_files')) && <b>{count}</b>}
        {context && <details className="col-span-full min-w-0 text-ink-2">
          <summary className="cursor-pointer">{delayed?w.around:w.before}</summary>
          {kind==='zb_path' && <p className="py-1">{w.pathHint}</p>}
          {context.length ? context.map((e,n)=><div key={n} className="flex gap-2 py-0.5"><time>{format.format(e.at)}</time>{w.event[e.kind]}</div>) : <p>{w.absent}</p>}
          <p className="text-ink-3">{w.limits}</p>
        </details>}
      </li>;
    })}
  </ol>;
}

function Erase({at}:{at?:number}) {
  const [ask,setAsk]=useState(false);
  const {w}=useWords();
  const label=at==null?w.clear:w.remove;
  if(!ask) return <Button kind="quiet" tone="danger" size="sm" onClick={()=>setAsk(true)}><Trash2 size={13} aria-hidden="true" />{label}</Button>;
  return <div className="gl-row" role="group" aria-label={label}>
    {at==null && <span>{w.keep}</span>}
    <Button tone="neutral" size="sm" onClick={()=>setAsk(false)}>{w.cancel}</Button>
    <Button tone="danger" size="sm" onClick={()=>{
      if(at==null)liveActions.clear();
      else liveActions.removeClip(at);
      setAsk(false);
    }}>{label}</Button>
  </div>;
}

function Session({state}:{state:LiveState}) {
  const {t}=useTranslation();
  const report=state.enabled && state.tracking;
  const {w,language}=useWords();
  const [failed,fail]=useState(false);
  const full=state.clips.length>=10;
  const live=state.status==='running';
  const clipAllowed=(live || state.status==='ended') && state.events.length>0 && !full && !state.clips.some(clip=>clip.at===state.end);
  const start=state.start;
  return <section className="pz-gl text-xs text-ink-2" data-help="monitor.guardianLive" aria-label="Guardian Live">
    <div className="gl-box">
      <header className="gl-row">
        <h2><Shield size={16} aria-hidden="true" />Guardian Live</h2>
        <Signals state={state} />
        <Button className="ms-auto" size="sm" tone={state.enabled?'neutral':'good'} aria-pressed={state.enabled}
          disabled={!state.available} onClick={()=>{fail(false);liveActions.enable(!state.enabled);}}>{state.enabled?w.disable:w.enable}</Button>
      </header>
      {!state.available && <p className="text-warn-300">{w.profile}</p>}
      <p>{w.privacy}</p>
      <p className="text-ink-3">{w.limits}</p>
      {report && <section className="gl-box" aria-label={t('externalLaunch.process')}>
        <header className="gl-row"><strong>{t(report.launcher?'externalLaunch.external':'externalLaunch.process')}</strong>
          <span>{t(report.active?'externalLaunch.active':'externalLaunch.ended')}</span>
          <time>{new Date(report.started*1000).toLocaleString(language)}</time>
        </header>
        <div className="gl-row">
          <span>{t('externalLaunch.children')} <b>{report.descendants}</b></span>
          <span>{t('externalLaunch.peak')} <b>{report.peak_external??'—'}</b></span>
        </div>
        {report.launcher && <p>{t(report.game_seen?'externalLaunch.linked':'externalLaunch.unlinked')}</p>}
        {report.partial && <p className="text-warn-300">{w.partial}</p>}
        <p className="text-ink-3">{t('externalLaunch.observed')}</p>
      </section>}
      {live && <div className="gl-row gl-connections">
        <Network size={15} aria-hidden="true" />
        {state.supported ? <>
          <span className="flex-1">{w.tcp}</span>
          <span className="gl-counter">{w.external} <b>{state.external??'—'}</b></span>
          <span className="gl-counter">{w.local} <b>{state.local??'—'}</b></span>
        </> : w.unsupported}
      </div>}
      <p>{w.scope}</p>
    </div>
    <div className="gl-columns">
      <div className="gl-box">
        <header className="gl-row">
          <h3><History size={15} aria-hidden="true" />{w.timeline} · {state.events.length}</h3>
          {start!=null && <time className="text-ink-3">{new Date(start).toLocaleString(language)}</time>}
        </header>
        <div className="gl-row">
          <Button size="sm" tone="fav" disabled={!live} onClick={()=>{fail(false);liveActions.mark();}}><Bookmark size={14} aria-hidden="true"/>{w.mark}</Button>
          <Button size="sm" tone="good" disabled={!clipAllowed} onClick={()=>fail(!liveActions.clip())}><Scissors size={14} aria-hidden="true"/>{w.save}</Button>
        </div>
        <p className="text-ink-3">{w.coverage}</p>
        {failed && !state.storageError && clipAllowed && <p role="status" className="text-warn-300">{w.noRecent}</p>}
        <div className="gl-feed" tabIndex={0} role="region" aria-label={w.timeline}><Timeline events={state.events} /></div>
        {!!state.events.length && <div className="gl-row"><Erase key={start??'last'} /></div>}
      </div>
      <div className="gl-box">
        <h3 aria-live="polite"><Scissors size={15} aria-hidden="true" />{w.clips} · {state.clips.length}/10</h3>
        <p className="text-ink-3">{w.autoHint}</p>
        {full && <p role="status">{w.full}</p>}
        {!state.clips.length && <p className="text-ink-3">{w.save} → {w.clips}</p>}
        {[...state.clips].sort((a,b)=>b.at-a.at).map(clip=><details key={clip.at} className="gl-clip">
          <summary>
            <ChevronDown size={13} aria-hidden="true"/>
            {clip.automatic && <span className="gl-counter text-info-300">{w.automatic}</span>}
            <time>{new Date(clip.at).toLocaleString(language)}</time>
            <b>{clip.events.length}</b>
          </summary>
          <div className="gl-feed" tabIndex={0} role="region" aria-label={new Date(clip.at).toLocaleString(language)}><Timeline events={clip.events} /></div>
          <div className="gl-row"><Erase at={clip.at}/></div>
        </details>)}
      </div>
    </div>
  </section>;
}

export function GuardianLiveView() {
  const state=useGuardianLive();
  return <Session state={state} key={state.scope}/>;
}

export function GuardianLiveDoctor({onOpen}:{onOpen:()=>void}) {
  const state=useGuardianLive();
  const {w}=useWords();
  if(!state.available) return null;
  return <section aria-label="Guardian Live" className="pz-gl gl-box text-xs text-ink-2">
    <div className="gl-row">
      <h3><Clock3 size={14} aria-hidden="true"/>Guardian Live</h3>
      <Signals state={state}/>
      <Button size="sm" tone="go" className="ms-auto" onClick={onOpen}>{w.open}<ArrowRight size={13} aria-hidden="true"/></Button>
    </div>
    {state.events.some(e=>errors.some(kind=>kind===e.kind)) && <p>{w.review} {w.scope}</p>}
    {state.events.some(e=>e.kind==='stall'||e.kind==='stall_wait') && <p>{w.stallHint}</p>}
    {state.events.some(e=>e.kind==='zb_path') && <p>{w.pathHint}</p>}
  </section>;
}

