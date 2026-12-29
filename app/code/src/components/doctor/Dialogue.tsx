import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Volume2, Square } from 'lucide-react';
import { issueStateOf } from '../../utils/issueState';
import type { HealthReport } from '../../types';
import { Button } from '../../theme/ui';
import { Draft } from './Draft';
import { DoctorBadge } from './DoctorBadge';

export type Exchange = { question:string; reply:string; model?:string; effort?:string };

export function nextTurn(turns:Exchange[], turn:Exchange) {
  return [...turns.slice(-29),turn];
}

export function openSession(turns:Exchange[],history:Exchange[][],index=-1) {
  const selected=history[index] ?? [];
  const rest=history.filter((_,i)=>i!==index);
  return {selected,archive:(turns.length?[turns,...rest]:rest).slice(0,8)};
}
export function recent(turns:Exchange[], available:number) {
  const selected: Exchange[] = [];
  for (const {question,reply} of turns.slice(-4).reverse()) {
    const turn={question,reply};
    if (JSON.stringify([turn, ...selected]).length > Math.min(4300, available)) break;
    selected.unshift(turn);
  }
  return selected.length ? JSON.stringify(selected) : '';
}

export function guidedIssues(report?: HealthReport | null, checking?:boolean) {
  if (checking || !report || report.partial) return null;
  return {act:report.issues.filter(i => issueStateOf(i)==='act'), recommended:report.issues.filter(i=>issueStateOf(i)==='recommended')};
}

export function localVoice(voices:SpeechSynthesisVoice[], language:string) {
  const key = language.toLowerCase();
  const candidates = voices.filter(v=>v.localService && v.lang.toLowerCase().split('-')[0]===key.split('-')[0]);
  return candidates.find(v=>v.lang.toLowerCase()===key) ?? candidates[0];
}

export function ReadAloud({text}:{text:string}) {
  const {t,i18n}=useTranslation();
  const [state,set]=useState<'ready'|'speaking'|'failed'>('ready');
  const active=useRef<SpeechSynthesisUtterance | null>(null);
  const stop=()=>{
    if (active.current) {
      active.current=null;
      window.speechSynthesis.cancel();
    }
  };
  useEffect(()=>{ set('ready'); return stop; },[text,i18n.language]);
  function play(){
    if (active.current) {stop();set('ready');return;}
    const service=window.speechSynthesis;
    const voice=localVoice(service?.getVoices() ?? [], i18n.language);
    if(!voice){set('failed');return;}
    const msg=new SpeechSynthesisUtterance(text);
    msg.lang=voice.lang;
    msg.voice=voice;
    active.current=msg;
    msg.onend=()=>{if(active.current===msg){active.current=null;set('ready');}};
    msg.onerror=()=>{if(active.current===msg){active.current=null;set('failed');}};
    set('speaking');
    service.speak(msg);
  }
  return <span data-speaking={state==='speaking'}>
    <Button type="button" tone="neutral" kind="quiet" size="sm" onClick={play}>
      {state==='speaking'?<Square size={13}/>:<Volume2 size={14}/>} {t(state==='speaking'?'doctorFlow.stop':'doctorFlow.speak')}
    </Button>
    {state==='failed' && <small role="status">{t('doctorFlow.unavailable')}</small>}
  </span>;
}

export function useThread(question:string, extra:string) {
  const [turns,save]=useState<Exchange[]>([]);
  const [history,archive]=useState<Exchange[][]>([]);
  const switchTo=(index=-1)=>{
    const {selected,archive:other}=openSession(turns,history,index);
    archive(other);
    save(selected);
    allow(!selected.length);
  };
  const [carry,allow]=useState(true);
  const base=[question.trim(),extra].filter(Boolean).join('\n\n');
  const previous=recent(turns,8000-base.length-80);
  const message=carry && previous ? 'Earlier messages (context only):\n'+previous+'\nCurrent request:\n'+base : base;
  const append=(reply:string,model?:string,effort?:string)=>save(old=>nextTurn(old,{question:question.trim(),reply,model,effort}));
  return {turns,history,switchTo,question,carry,allow,previous,message,append,clear:()=>{save([]);archive([]);allow(true);}};
}

export function Thread({thread,edit,busy,clear,children}:{thread:ReturnType<typeof useThread>;edit:(s:string)=>void;busy:boolean;clear:()=>void;children?:React.ReactNode}) {
  const {t}=useTranslation();
  const log=useRef<HTMLDivElement>(null);
  const turns=thread.turns;
  const waiting=useRef(false);
  useEffect(()=>{
    const el=log.current;
    const completed=waiting.current && !busy;
    waiting.current=busy;
    if (!el || !el.getClientRects().length) return;
    el.scrollTop=el.scrollHeight;
    if (!completed || !turns.length || !document.hasFocus()) return;
    const field=el.closest('.doc-thread')?.parentElement?.querySelector('textarea');
    if (!field || field.disabled || !field.getClientRects().length) return;
    if (document.activeElement===document.body) field.focus({preventScroll:true});
    const pane=field.closest<HTMLElement>('[data-win-body]');
    if (pane && document.activeElement===field) {
      const bottom=field.closest('.doc-compose')?.getBoundingClientRect().bottom ?? field.getBoundingClientRect().bottom;
      pane.scrollTop+=Math.max(0,bottom-pane.getBoundingClientRect().bottom+12);
    }
  },[turns,busy]);
  return <div className="doc-thread" aria-busy={busy}>
    <div className="doc-memory"><small>{t('doctorFlow.privacy')}</small>
      {!!turns.length && <Button type="button" size="sm" tone="neutral" disabled={busy || !!thread.question.trim()} onClick={()=>{clear();thread.switchTo();}}>{t('doctorFlow.new')}</Button>}
    {(!!thread.history.length || !!turns.length) && <>
      {!!thread.history.length && <select className="pz-input min-w-0 flex-1" aria-label={t('doctorFlow.chat')} disabled={busy || !!thread.question.trim()} value="" onChange={e=>{if(e.target.value!==''){clear();thread.switchTo(Number(e.target.value));}}}>
        <option value="">{t('doctorFlow.resume')} · {thread.history.length}</option>
        {thread.history.map((items,i)=><option value={i} key={i}>{items[0].question.slice(0,70)}</option>)}
      </select>}
      <Button type="button" tone="neutral" size="sm" disabled={busy} onClick={()=>{clear();thread.clear();}}>{t('doctorFlow.erase')}</Button>
    </>}
    </div>
    {!thread.question && !busy && <div className="doc-prompts">
      {['luaDraft','projectDraft'].map(kind=><Button key={kind} type="button" size="sm" tone="neutral" onClick={e=>{
        const field=e.currentTarget.closest('.doc-thread')?.parentElement?.querySelector<HTMLTextAreaElement>('.doc-compose textarea');
        edit(t(kind+'.prompt')+' ');
        requestAnimationFrame(()=>{field?.focus();field?.setSelectionRange(field.value.length,field.value.length);});
      }}>{t(kind+'.start')}</Button>)}
    </div>}
    <div className="doc-transcript"  role="log" ref={log}>
      {turns.map((turn,i)=><div key={i}>
        <div className="doc-bubble doc-mine"><strong>{t('doctorFlow.you')}</strong><p>{turn.question}</p></div>
        <div className="doc-bubble"><div className="doc-sender"><DoctorBadge/>{turn.model && <small>{turn.model}{turn.effort && ' · '+t('doctorFlow.'+turn.effort,{defaultValue:turn.effort})}</small>}<ReadAloud text={turn.reply}/></div><p>{turn.reply}</p>
          <Draft key={turn.reply} reply={turn.reply}/>
          {i===turns.length-1 && children}
        </div>
      </div>)}
      {busy && <><div className="doc-bubble doc-mine">{thread.question}</div><div className="doc-thinking"><DoctorBadge/> ···</div></>}
    </div>
    {!!turns.length && <>
      <div className="doc-carry">{thread.previous ? <>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" disabled={busy} checked={thread.carry} onChange={e=>thread.allow(e.target.checked)}/>{t('doctorFlow.include')}</label>
        {thread.carry && <details><summary className="cursor-pointer text-xs">{t('doctorFlow.messages')}</summary>
          <pre className="text-xs max-h-32 overflow-auto whitespace-pre-wrap break-words">{thread.previous}</pre>
        </details>}
      </> : <small role="status">{t('doctorFlow.noSpace')}</small>}</div>
      <div className="doc-prompts">{['explain','safe'].map(key=><Button type="button" tone="neutral" size="sm" key={key} disabled={busy || !thread.carry || !thread.previous || thread.question.length+t('doctorFlow.'+key).length+1>8000} onClick={()=>edit(t('doctorFlow.'+key))}>{t('doctorFlow.'+key)}</Button>)}</div>
    </>}
  </div>;
}
