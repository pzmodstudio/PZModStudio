import { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useTranslation } from 'react-i18next';
import type { AppInstance, ModInfo, ModGroup, ModMeta, StudioPathsUI, HealthIssue } from '../../types';
import { TauriService } from '../../services/tauri';
import { issueText } from '../../i18n/backendText';
import { enableWithRequirements, planToggle } from '../../utils/planner';
import { isStudioMod, STUDIO_GROUP } from '../../utils/studioMods';

export function previewGroup(mods:ModInfo[], ids:string[]) {
  const missing = new Set<string>();
  const protectedIds = ids.filter(isStudioMod);
  const next=enableWithRequirements(mods,ids);
  for(const id of ids){
    const found=mods.find(m=>m.mod_id===id);
    if(!found || found.not_installed || found.loadable_on_installed_build===false) missing.add(id);
    if(found && !found.enabled){
      const plan=planToggle(mods,id);
      plan?.missing.forEach(m=>missing.add(m.id));
      plan?.blocked.forEach(m=>missing.add(m.mod_id));
    }
  }
  const current=new Set(mods.filter(m=>m.enabled).map(m=>m.mod_id));
  const additions=next.filter(m=>m.enabled && !current.has(m.mod_id)).map(m=>m.mod_id);
  return {next,missing:[...missing],protectedIds,additions};
}

type Props={buttonRef:React.Ref<HTMLButtonElement>;paths:StudioPathsUI;mods:ModInfo[];target:AppInstance;profiles:AppInstance[];meta:ModMeta;
  change:(fn:()=>Promise<ModMeta>,done?:string)=>Promise<boolean>; apply:(mods:ModInfo[])=>void};
type Source=ModGroup & {profile:string};

export function GroupTransfer({buttonRef,paths,mods,target,profiles,meta,change,apply}:Props){
  const {t}=useTranslation();
  const ref=useRef<HTMLDialogElement>(null);
  const [items,setItems]=useState<Source[]>([]);
  const [selected,pick]=useState(-1);
  const [name,rename]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  const [preview,setPreview]=useState<(ReturnType<typeof previewGroup> & {issues:HealthIssue[]})>();
  const group=items[selected];
  const key=JSON.stringify(mods.map(m=>[m.mod_id,m.enabled,m.not_installed]));
  useEffect(()=>{setPreview(undefined);pick(-1);},[key]);
  async function open(){
    ref.current?.showModal();
    pick(-1);setItems([]);setError(false);setPreview(undefined);setBusy(true);
    try{
      const groups=await invoke<Source[]>('other_groups_cmd',{paths,target:target.id});
      setItems(groups.filter(g=>profiles.some(p=>p.id===g.profile)));
    }catch{setError(true);}finally{setBusy(false);}
  }
  async function inspect(index:number){
    pick(index);setPreview(undefined);setError(false);
    const g=items[index];rename(g?.name??'');
    if(!g)return;
    const plan=previewGroup(mods,g.mods);
    setBusy(true);
    try {
      const result=await TauriService.getModHealth(paths,plan.next.filter(m=>m.enabled).map(m=>m.mod_id));
      setPreview({...plan,issues:result.report.issues.filter(i=>i.severity!=='info')});
    }catch{setError(true);}finally{setBusy(false);}
  }
  const duplicate=!name.trim() || [STUDIO_GROUP,...meta.groups.map(g=>g.name)].some(n=>n.toLowerCase()===name.trim().toLowerCase());
  async function copy(enable:boolean){
    if(!group || !preview || busy || duplicate)return;
    setBusy(true);
    try{
      const ok=await change(()=>invoke<ModMeta>('copy_group_cmd',{paths,target:target.id,source:group.profile,group:group.name,ids:group.mods,name:name.trim()}),t('sets.copied'));
      if(ok){if(enable)apply(preview.next);ref.current?.close();}
      else setError(true);
    }finally{setBusy(false);}
  }
  return <>
    <button ref={buttonRef} data-tone="go" className="pz-btn text-xs" onClick={()=>void open()}>{t('sets.title')}</button>
    <dialog ref={ref} className="m-auto p-5 rounded-xl border border-line bg-surface text-ink w-[640px] max-w-[95vw] max-h-[85vh] text-sm overflow-y-auto text-left normal-case tracking-normal">
      <div className="space-y-3">
        <h3 className="font-bold">{t('sets.title')} → {target.name}</h3>
        <p>{t('sets.hint')}</p>
        <select className="bg-surface-up w-full p-2" disabled={busy} aria-label={t('sets.title')} value={selected} onChange={e=>void inspect(+e.target.value)}>
          <option value={-1}>{t('sets.select')}</option>
          {items.map((g,i)=><option key={i} value={i}>{profiles.find(p=>p.id===g.profile)?.name} · {g.name} ({g.mods.length})</option>)}
        </select>
        {busy && <progress className="w-full"/>}
        {error && <p role="alert">{t('sets.failed')}</p>}
        {!items.length && !busy && !error && <p>{t('sets.empty')}</p>}
        {group && preview && <>
          <input value={name} aria-label={t('sets.name')} className="w-full bg-surface-up p-2" onChange={e=>rename(e.target.value)}/>
          {duplicate && <p className="text-warn">{t('sets.name')}</p>}
          <p className="break-words">{group.mods.join(', ')}</p>
          <p>{t('sets.add')} ({preview.additions.length}) · {preview.additions.join(', ')}</p>
          {!!preview.missing.length && <p className="text-warn">{t('fz.err.missing')} · {preview.missing.join(', ')}</p>}
          {!!preview.protectedIds.length && <p className="text-warn">{t('sets.excluded')} · {preview.protectedIds.join(', ')}</p>}
          {!!preview.issues.length && <details><summary className="text-warn">{t('fz.issues')} ({preview.issues.length})</summary>
            {preview.issues.map((issue,i)=><p key={i}>{issueText(issue)}</p>)}
          </details>}
          <div className="flex gap-2">
            <button data-tone="neutral" className="pz-btn" disabled={busy || duplicate || !!preview.protectedIds.length} onClick={()=>void copy(false)}>{t('sets.copy')}</button>
            <button data-tone="go" className="pz-btn" disabled={busy || duplicate || !!preview.protectedIds.length || !!preview.missing.length} onClick={()=>void copy(true)}>{t('sets.apply')}</button>
          </div>
        </>}
        <button data-tone="neutral" className="pz-btn" onClick={()=>ref.current?.close()}>{t('javaReview.close')}</button>
      </div>
    </dialog>
  </>;
}
