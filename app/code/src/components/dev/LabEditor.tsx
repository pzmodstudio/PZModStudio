import {useTranslation} from 'react-i18next';
import {Button} from '../../theme/ui';
import {maxFiles,withinLimits,type ProjectFile} from './projectDraft';
import {changes} from './labProposal';

export function LabEditor({files,draft,edit,checks,review}:{
  files:ProjectFile[];draft:ProjectFile[];edit:(draft:ProjectFile[])=>void;checks?:string[];review:boolean;
}){
  const {t}=useTranslation();
  const label=(key:string)=>t('doctorLab.'+key);
  const delta=changes(files,draft);
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong>{t('projectDraft.title')} · {draft.length}/{maxFiles}</strong>
      {!review && <Button tone="neutral" size="sm" disabled={draft.length>=maxFiles}
        onClick={()=>edit([...draft,{path:'42/media/lua/shared/',content:''}])}>{t('projectDraft.add')}</Button>}
    </div>
    {!review && <p className="text-xs">{label('compare')}</p>}
    {!review && draft.map((f,i)=>{
      const original=files.find(x=>x.path===f.path);
      const error=checks?.[i];
      const update=(v:Partial<ProjectFile>)=>edit(draft.map((o,j)=>i===j?{...o,...v}:o));
      return <details key={i} open={original?.content!==f.content||!!error||undefined}>
        <summary className="cursor-pointer break-all">{f.path || '…'} {error?' ⚠':original?.content!==f.content?' •':''}</summary>
        <div className="flex flex-wrap gap-2 items-end py-2">
          <label className="grid flex-1 gap-1 text-xs">{t('projectDraft.file')}
            <input className="pz-input pz-field px-2 py-1 min-w-0 font-mono" maxLength={240} spellCheck={false}
              value={f.path} onChange={e=>update({path:e.target.value})}/>
          </label>
          <Button size="sm" tone="neutral" onClick={()=>edit(draft.filter((_,j)=>i!==j))}>{t('projectDraft.remove')}</Button>
        </div>
        <div className="grid gap-2 md:grid-cols-2">
          <pre className="max-h-56 overflow-auto text-xs pz-card-flat p-2">{original?.content??label('added')}</pre>
          <textarea aria-label={f.path||t('projectDraft.source')} spellCheck={false} maxLength={16000} value={f.content}
            className="pz-input pz-field p-2 font-mono text-xs h-56" onChange={e=>update({content:e.target.value})}/>
        </div>
        {error && <p role="alert">{['path','duplicate','content','failed'].includes(error)?t('projectDraft.'+error):error}</p>}
      </details>;
    })}
    {!withinLimits(draft) && <p role="alert">{t('projectDraft.content')}</p>}
    {delta.length>0 && <ul className="list-none grid gap-1 p-2 pz-card-flat">
      {delta.map(({path,kind,original,proposal})=><li key={path} className="break-all">
        <strong>{label(kind)}</strong> · {path}
        {review && <div className="grid gap-2 md:grid-cols-2">
          <pre className="max-h-44 overflow-auto text-xs p-2">{original??'—'}</pre>
          <pre className="max-h-44 overflow-auto text-xs p-2">{proposal??'—'}</pre>
        </div>}
        {!review && kind==='removed' && original!==undefined && <Button className="ml-2" size="sm" tone="neutral"
          disabled={draft.length>=maxFiles} onClick={()=>edit([...draft,{path,content:original}])}>{t('luaDraft.keep')}</Button>}
      </li>)}
    </ul>}
  </div>;
}

