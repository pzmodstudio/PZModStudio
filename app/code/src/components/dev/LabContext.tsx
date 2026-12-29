import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../theme/ui';
import { buildPrompt, countLines, full, selectAll, selectedContext, type LabEvidence, type Selection } from './labProposal';

export function LabContext({data,note,busy,submit}:{
  data:LabEvidence; note:string; busy:boolean;
  submit:(prompt:string,selection:Selection,structure:boolean)=>void;
}) {
  const {t}=useTranslation();
  const label=(key:string)=>t('doctorLab.'+key);
  const [selection,select]=useState<Selection>(()=>selectAll(data.files));
  const [goal,request]=useState('');
  const [include,share]=useState(false);
  const [structure,allow]=useState(false);
  const prompt=buildPrompt(data,selection,goal,include?note:'',structure);
  const picks=selectedContext(data.files,selection);
  const invalid=!picks.length||picks.length!==data.files.filter(f=>selection[f.path]).length;
  return <details>
    <summary className="cursor-pointer">{label('review')}</summary>
    <fieldset disabled={busy} className="grid gap-2 pt-2 text-xs min-w-0">
      <label className="grid gap-1">{label('goal')}
        <textarea rows={2} className="pz-input pz-field p-2" value={goal} onChange={e=>request(e.target.value)} maxLength={2000}/>
      </label>
      {note && <label><input type="checkbox" checked={include} onChange={e=>share(e.target.checked)}/> {label('include')}</label>}
      <div className="flex items-center gap-2 flex-wrap">
        <strong>{label('context')}</strong>
        <Button size="sm" tone="neutral" onClick={()=>select(selectAll(data.files))}>{label('all')}</Button>
        <Button size="sm" tone="neutral" onClick={()=>select({})}>{label('none')}</Button>
      </div>
      <p>{label('range')}</p>
      {data.files.map(f=>{
        const range=selection[f.path];
        const len=countLines(f.content);
        return <div key={f.path} className="flex flex-wrap gap-2 items-center">
          <label className="break-all flex-1 min-w-44"><input type="checkbox" checked={!!range}
            onChange={e=>select({...selection,[f.path]:e.target.checked?full(f):undefined})}/> {f.path}</label>
          {range && (['start','end'] as const).map(k=><label key={k}>{label(k)} <input type="number" className="pz-input pz-field px-1 w-20"
            min={1} max={len} value={range[k]||''} onChange={e=>select({...selection,[f.path]:{...range,[k]:Number(e.target.value)}})}/></label>)}
          <span> / {len}</span>
        </div>;
      })}
      <label><input type="checkbox" checked={structure} onChange={e=>allow(e.target.checked)}/> {label('structure')}</label>
      <strong>{label('preview')} · {prompt.length}/8000</strong>
      <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all text-xs p-2 pz-card-flat">{prompt}</pre>
      {invalid ? <p role="alert">{label('select')}</p> : prompt.length>8000 && <p role="alert">{label('large')}</p>}
      <div><Button tone="good" size="sm" disabled={busy||invalid||prompt.length>8000}
        onClick={()=>submit(prompt,selection,structure)}>{label('send')}</Button></div>
    </fieldset>
  </details>;
}

