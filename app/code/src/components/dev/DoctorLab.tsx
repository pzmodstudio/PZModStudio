import { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useTranslation } from 'react-i18next';
import { Button } from '../../theme/ui';
import { useProjectCheck, type ProjectFile } from './projectDraft';
import { applyProposal, changes, type LabEvidence, type Selection } from './labProposal';
import { LabContext } from './LabContext';
import { LabEditor } from './LabEditor';

type Result = LabEvidence & {
  backup?:string; dir:string; running:boolean; note:string; dependencies:string[]; sandbox:boolean; root:string;
};
const empty: ProjectFile[] = [];

export function DoctorLab({id, fresh=false}:{id:string;fresh?:boolean}) {
  const { t } = useTranslation();
  const label = (key:string) => t('doctorLab.' + key);
  const [result, set] = useState<Result>();
  const [canImport, offer] = useState(false);
  const [draft, edit] = useState<ProjectFile[]>();
  const [note, annotate] = useState<string>();
  const [deps, include] = useState<string>();
  const [replyText, explain] = useState('');
  const [message, say] = useState('');
  const [busy, lock] = useState(false);
  const [confirm, ask] = useState('');
  const seq = useRef(0);
  const checks = useProjectCheck(draft ?? empty);
  const editing = !!draft;
  const active = !!result?.running && !!result.report && result.report.state!=='changed' && !draft && !busy && !confirm;
  useEffect(() => {
    if (editing || busy || confirm) return;
    let live = true;
    const read = async () => {
      const n = ++seq.current;
      try {
        const data = await invoke<Result>('doctor_lab_cmd',{id,action:'open'});
        if(live && n === seq.current && data?.files) { set(data); offer(false); }
      } catch(e) {
        if(!live || n!==seq.current) return;
        if(!fresh && String(e)==='unknown') offer(true);
        else if(fresh || String(e)!=='path') say('failed');
      }
    };
    void read();
    const timer = active ? setInterval(read, 8000) : undefined;
    return () => {live = false; clearInterval(timer);};
  },[id,active,editing,busy,confirm,fresh]);

  const files=result?.files??empty;
  const depsText=deps??result?.dependencies?.join(', ')??'';
  const dependencies=depsText.split(',').map(s=>s.trim()).filter(Boolean);
  const noteText=note??result?.note??'';
  const dirty=noteText!==(result?.note??'');
  async function act(action:string,request?:{prompt:string;selection:Selection;structure:boolean}) {
    if (busy) return;
    ++seq.current;
    lock(true); explain(''); say(''); ask('');
    try {
      if(request){
        const {reply} = await invoke<{reply:string}>('studio_gpt_cmd',{action:'ask',model:null,effort:null,prompt:request.prompt,allowReads:false,profileRead:null});
        const fixes=applyProposal(files,request.selection,reply,request.structure);
        if(!fixes){explain(reply);say('proposal');return;}
        edit(fixes);
      } else {
        const data = await invoke<Result>('doctor_lab_cmd',{action,id,before:files,after:draft,backup:result?.backup,
          dependencies:action==='test'?dependencies:undefined,note:action==='note'?noteText:undefined});
        set(data); edit(undefined); offer(false);
        if(action==='note'){annotate(undefined);say('noteSaved');}
        if(action==='test') include(undefined);
        if(action==='apply'||action==='undo') say('saved');
      }
    } catch(e) {
      say(action==='gpt'?'proposal':['busy','changed','rollback','dependency','invalid','install'].includes(String(e))?String(e):'failed');
    } finally {lock(false);}
  }
  const btn = (key:string,click:()=>void,disabled=false) =>
    <Button tone="neutral" type="button" size="sm" disabled={busy||disabled} onClick={click}>{label(key)}</Button>;
  const status=<>
    {message && <p role="status">{label(message)}</p>}
    {busy && <progress/>}
  </>;
  const decision=confirm && <div className="space-y-2">
    <p>{label(confirm==='import'?'owner':confirm==='undo'?'restore':confirm==='test'?'newWorld':'write')}</p>
    {btn('confirm',()=>void act(confirm))} {btn('cancel',()=>ask(''))}
  </div>;
  if(!result) return canImport ? <section className="pz-card-flat p-3 space-y-2 text-sm">
    <strong>{label('title')} · {id}</strong>
    <p>{label('importGuide')}</p>
    {status}
    {decision||btn('import',()=>ask('import'))}
  </section> : message ? <p role="alert">{label(message)}</p> : null;
  const {issues,report,backup,running} = result;
  const changed = draft && changes(files,draft).length>0;
  const depsChanged=dependencies.join(',')!==(result.dependencies??[]).join(',');
  return <section className="pz-card-flat p-3 space-y-2 text-sm min-w-0" aria-busy={busy}>
    <strong>{label('title')} · {id}</strong>
    {result.sandbox && <p>{label('copy')}</p>}
    <p role="status">{label(issues.length?'invalid':report?.state ?? 'ready')}</p>
    {issues.map((e,i)=><pre key={i} className="whitespace-pre-wrap break-all">{e.path} · {e.message}</pre>)}
    {report?.errors.map((e,i)=><p key={i}>{e.file} {e.line} · {e.error} ×{e.count}</p>)}
    <p className="text-xs">{label('guide')}</p>
    <details className="text-xs">
      <summary className="cursor-pointer">{label('paths')}</summary>
      <code className="block break-all">{result.root}</code>
      <code className="block break-all">{result.dir}</code>
    </details>
    {status}
    {replyText && <pre className="max-h-56 overflow-auto whitespace-pre-wrap">{replyText}</pre>}
    {!draft && (!confirm || confirm==='test') && <>
      <details open={!!dependencies.length||undefined}>
        <summary className="cursor-pointer">{label('deps')} · {dependencies.length}/12</summary>
        <label className="grid gap-1 text-xs pt-1">{label('depsHint')}
          <input className="pz-input pz-field px-2 py-1" disabled={busy||!!confirm} maxLength={1500}
            value={depsText} onChange={e=>include(e.target.value)}/>
        </label>
        {dependencies.length>12 && <p role="alert">{label('dependency')}</p>}
      </details>
      {!confirm && <div className="flex flex-wrap gap-2">
        {btn(report?'retest':'test',()=>depsChanged?ask('test'):void act('test'),running||!!issues.length||dependencies.length>12)}
        {btn('refresh',()=>void act('open'))}
        {btn('edit',()=>edit(files))}
        {backup && btn('undo',()=>ask('undo'),running)}
      </div>}
    </>}
    {!draft && !confirm && <>
      <details>
        <summary className="cursor-pointer">{label('note')} · {noteText.length}/2000</summary>
        <label className="grid gap-1 text-xs py-2">{label('noteHint')}
          <textarea className="pz-input pz-field p-2" rows={3} maxLength={2000} disabled={busy}
            value={noteText} onChange={e=>annotate(e.target.value)}/>
        </label>
        {btn('saveNote',()=>void act('note'),!dirty)}
      </details>
      <LabContext data={result} note={result.note??''} busy={busy}
        submit={(prompt,selection,structure)=>void act('gpt',{prompt,selection,structure})}/>
    </>}
    {draft && <>
      <LabEditor files={files} draft={draft} edit={edit} checks={checks} review={!!confirm||busy}/>
      {!confirm && <div className="flex gap-2">
        {btn('apply',()=>ask('apply'),running||!changed||!checks||checks.some(Boolean))}
        {btn('cancel',()=>{edit(undefined);say('');})}
      </div>}
      {running && <p>{label('busy')}</p>}
    </>}
    {decision}
  </section>;
}
