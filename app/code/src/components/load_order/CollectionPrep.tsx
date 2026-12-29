import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ModInfo, WorkshopItem, ModGroup } from '../../types';
import { TauriService } from '../../services/tauri';
import { isStudioMod, isStudioGroup } from '../../utils/studioMods';

export function candidates(mods:ModInfo[]){
  const ids=new Set<string>();
  const excluded:string[]=[];
  for(const m of mods){
    const id=m.workshop_id;
    if(!id || !/^[1-9]\d{0,19}$/.test(id) || id==='9999999999' || m.not_installed || isStudioMod(m.mod_id) || m.is_packaged){
      excluded.push(m.mod_id);
    }else ids.add(id);
  }
  return {ids:[...ids],excluded};
}

export function verified(ids:string[],items:Pick<WorkshopItem,'workshop_id'|'found'|'is_project_zomboid'|'public_item'|'banned'|'is_collection'>[]){
  const byId=new Map(items.map(i=>[i.workshop_id,i]));
  const links:string[]=[];
  const unavailable:string[]=[];
  for(const id of ids){
    const item=byId.get(id);
    if(item?.found && item.is_project_zomboid && item.public_item && !item.banned && !item.is_collection){
      links.push('https://steamcommunity.com/sharedfiles/filedetails/?id='+id);
    }else unavailable.push(id);
  }
  return {links,unavailable};
}

export function CollectionPrep({mods,groups}:{mods:ModInfo[];groups:ModGroup[]}){
  const {t}=useTranslation();
  const ref=useRef<HTMLDialogElement>(null);
  const [name,select]=useState('');
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState('');
  const [result,setResult]=useState<{key:string;links:string[];unavailable:string[]}>();
  const group=groups.find(g=>g.name===name);
  const members=new Set(group?.mods);
  const chosen=mods.filter(m=>name?members.has(m.mod_id):m.enabled);
  const {ids,excluded}=candidates(chosen);
  if(group)for(const id of group.mods)if(!chosen.some(m=>m.mod_id===id))excluded.push(id);
  const key=JSON.stringify([name,ids]);
  const ready=result?.key===key?result:null;
  function reset(value:string){select(value);setResult(undefined);setNote('');}
  async function check(){
    setBusy(true);setNote('');setResult(undefined);
    try{setResult({key,...verified(ids,await TauriService.workshopDetails(ids))});}
    catch{setNote(t('sets.failed'));}finally{setBusy(false);}
  }
  return <>
    <button data-tone="look" className="pz-btn text-xs" onClick={()=>{reset('');ref.current?.showModal();}}>{t('sets.steam')}</button>
    <dialog ref={ref} className="m-auto p-5 rounded-xl border border-line bg-surface text-ink w-[660px] max-w-[95vw] max-h-[85vh] text-sm overflow-y-auto text-left normal-case tracking-normal">
      <div className="space-y-3">
        <h3 className="font-bold">{t('sets.steam')}</h3>
        <p>{t('sets.guide')}</p>
        <select disabled={busy} value={name} onChange={e=>reset(e.target.value)} aria-label={t('sets.steam')} className="bg-surface-up p-2 w-full">
          <option value="">{t('sets.active')}</option>
          {groups.filter(g=>!isStudioGroup(g)).map(g=><option key={g.name} value={g.name}>{g.name}</option>)}
        </select>
        {!!excluded.length && <details><summary>{t('sets.excluded')} ({excluded.length})</summary>{excluded.join(', ')}</details>}
        <button data-tone="look" className="pz-btn" disabled={!ids.length || busy} onClick={()=>void check()}>{t('sets.check')} ({ids.length})</button>
        {busy && <progress className="w-full"/>}
        {ready && <>
          {!!ready.unavailable.length && <details><summary className="text-warn">{t('sets.unavailable')} ({ready.unavailable.length})</summary>{ready.unavailable.join(', ')}</details>}
          {!!ready.links.length && <>
            <textarea className="bg-surface-up p-2 w-full text-xs" rows={6} readOnly aria-label={t('sets.links')} value={ready.links.join('\n')} onFocus={e=>e.target.select()}/>
            <div className="flex flex-wrap gap-2">
              <button data-tone="neutral" className="pz-btn" onClick={()=>navigator.clipboard.writeText(ready.links.join('\n')).then(()=>setNote(t('sets.ok')),()=>setNote(t('sets.failed')))}>{t('sets.links')} ({ready.links.length})</button>
              <button data-tone="go" className="pz-btn" onClick={()=>void TauriService.openExternalUrl('https://steamcommunity.com/workshop/browse/?appid=108600&section=collections').catch(()=>setNote(t('sets.failed')))}>{t('sets.open')} ↗</button>
            </div>
          </>}
        </>}
        <span role="status">{note}</span>
        <button data-tone="neutral" className="pz-btn" onClick={()=>ref.current?.close()}>{t('javaReview.close')}</button>
      </div>
    </dialog>
  </>;
}
