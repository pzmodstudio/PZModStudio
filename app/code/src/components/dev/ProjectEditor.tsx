import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../theme/ui';
import { maxFiles, withinLimits, type ProjectFile } from './projectDraft';

export function ProjectEditor({files, errors, update, busy, maps}: {
  files: ProjectFile[]; errors?: string[]; update: (files: ProjectFile[]) => void; busy: boolean; maps: () => void;
}) {
  const { t } = useTranslation();
  const [selected, select] = useState(0);
  const [remove, ask] = useState(false);
  const index = Math.min(selected, files.length - 1);
  const file = files[index];
  const change = (next: Partial<ProjectFile>) => update(files.map((f, i) => i === index ? {...f, ...next} : f));
  const error = errors?.[index];
  const valid = withinLimits(files);
  const message = error && ['path','duplicate','content','failed'].includes(error) ? t('projectDraft.' + error) : error;
  return <section className="pz-card-flat p-3 grid gap-3 md:col-span-2 min-w-0">
    <div className="flex items-center gap-2 flex-wrap">
      <strong>{t('projectDraft.title')} · {files.length}/{maxFiles}</strong>
      <Button type="button" size="sm" tone="neutral" disabled={busy || files.length >= maxFiles} onClick={()=>{
        select(files.length); ask(false); update([...files, {path:'42/media/lua/shared/',content:''}]);
      }}>{t('projectDraft.add')}</Button>
      <Button type="button" size="sm" tone="neutral" disabled={busy} onClick={maps}>{t('developer.tabs.maps')} ↗</Button>
    </div>
    <div className="flex flex-wrap gap-2">
      {files.map((f,i)=><Button key={i} type="button" size="sm" tone={i===index?'good':'neutral'} aria-pressed={i===index} title={f.path}
        onClick={()=>{select(i);ask(false);}}><span className="max-w-48 truncate">{i===index?'▸ ':''}{errors?.[i] ? '⚠ ' : ''}{i+1} · {f.path.split('/').pop() || '…'}</span></Button>)}
    </div>
    <label className="grid gap-1 text-xs">{t('projectDraft.file')}
      <input className="pz-input pz-field px-3 py-2 font-mono text-xs min-w-0" value={file.path} onKeyDown={e=>{if(e.key==='Enter') e.preventDefault();}} disabled={busy} maxLength={240} spellCheck={false} onChange={e=>change({path:e.target.value})}/>
    </label>
    <label className="grid gap-1 text-xs">{t('projectDraft.source')} · {file.content.length}/16000
      <textarea className="pz-input pz-field px-3 py-2 font-mono text-xs min-w-0" disabled={busy} spellCheck={false} rows={11} value={file.content} maxLength={16000} onChange={e=>change({content:e.target.value})}/>
    </label>
    <div role="status" className="text-xs break-words">{!valid ? t('projectDraft.content') : !errors ? t('luaDraft.checking') : message || (errors.some(Boolean) ? t('projectDraft.other') : t('projectDraft.checked'))}</div>
    <p className="text-xs">{t('projectDraft.notice')}</p>
    {files.some(f=>f.path.startsWith('42/media/maps/')) && <p className="text-xs">{t('projectDraft.maps')}</p>}
    <div className="flex items-center flex-wrap gap-2">
      {!remove ? <Button type="button" size="sm" tone="neutral" disabled={busy} onClick={()=>ask(true)}>{t('projectDraft.remove')}</Button> :
        <><span>{t('projectDraft.remove')} · {file.path}?</span>
          <Button type="button" size="sm" tone="neutral" onClick={()=>ask(false)}>{t('luaDraft.keep')}</Button>
          <Button type="button" size="sm" tone="neutral" disabled={busy} onClick={()=>{select(Math.max(0,index-1));ask(false);update(files.filter((_,i)=>i!==index));}}>{t('projectDraft.remove')}</Button></>}
    </div>
  </section>;
}
