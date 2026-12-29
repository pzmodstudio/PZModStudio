import { invoke } from '@tauri-apps/api/core';

export type ScanTarget = { userZomboidDir: string; modId?: string; workshopId?: string };
type Evidence = { rule:string; capability:string; file:string; line:number|null; risk:'high'|'medium'|'low'|'info' };
export type ScanEntry = {
  engine:string; truncated?:boolean;
  id:string; name:string; workshopId:string|null; source:'workshop'|'local'|'upload'; shadowed:boolean;
  complete:boolean; files:number; hash:string; baseline:number|null; changed:boolean;
  capabilities:string[]; added:string[]; removed:string[]; hosts:string[]; evidence:Evidence[];
};
export type ScanResult = { complete:boolean; mods:ScanEntry[] };
type ScanStatus = 'loading'|'ready'|'busy'|'missing'|'failed';
export type ScanRecord = { key:string; target:ScanTarget; status:ScanStatus; at:number; result?:ScanResult };
export type ScanView = { records: ScanRecord[]; active?: string; focus: number };
const empty: ScanView = { records:[], focus:0 };
const views = new Map<string,ScanView>();
const listeners = new Set<()=>void>();
const pending = new Map<string,Promise<void>>();
let queue = Promise.resolve();
export const scanKey = ({userZomboidDir,modId,workshopId}:ScanTarget) =>
  JSON.stringify([userZomboidDir, modId || null, workshopId || null]);
export const scanView = (dir:string) => views.get(dir) ?? empty;
export const needsReview = ({status,result}:ScanRecord) => status !== 'loading' && (!result?.complete || result.mods.some(entry=>
  !entry.complete || entry.truncated || entry.added.length>0 || entry.evidence.some(e=>e.risk==='high'||e.risk==='medium')));
export function subscribeScans(fn:()=>void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
function update(dir:string, view:ScanView) {
  views.set(dir,view);
  for(const listener of listeners) listener();
}
function put(record:ScanRecord) {
  const dir = record.target.userZomboidDir;
  const view = scanView(dir);
  const records = [record,...view.records.filter(item=>item.key!==record.key)];
  update(dir,{...view,records});
}
export function clearScanFocus(dir:string,focus:number) {
  const view=scanView(dir);
  if (view.focus===focus) update(dir,{...view,focus:0});
}
export function pickScan(target:ScanTarget,focus=false) {
  const view=scanView(target.userZomboidDir);
  update(target.userZomboidDir,{...view,active:scanKey(target),focus:view.focus+Number(focus)});
}
export function scanDownloads(userZomboidDir:string, ids:string[]) {
  if (!userZomboidDir) return;
  const jobs = [...new Set(ids)].filter(id => /^[0-9]{1,20}$/.test(id)).map(workshopId => {
    const target = {userZomboidDir,workshopId};
    return {target,key:scanKey(target)};
  }).filter(job => !pending.has(job.key));
  for (let offset=0;offset<jobs.length;offset+=16) {
    const group = jobs.slice(offset,offset+16);
    const read = async () => {
      const workshopIds = group.map(job=>job.target.workshopId);
      const results = await invoke<Record<string,ScanResult|string>>('guardian_downloads_cmd',{userZomboidDir,workshopIds})
        .catch(error=>Object.fromEntries(workshopIds.map(id=>[id,String(error)])) as Record<string,string>);
      for(const job of group) {
        pending.delete(job.key);
        const result=results[job.target.workshopId];
        if (result && typeof result==='object') put({...job,status:'ready',result,at:Date.now()});
        else put({...job,status:result==='missing'||result==='busy'?result:'failed',at:Date.now()});
      }
    };
    queue=queue.then(read,read);
    for (const job of group) {
      pending.set(job.key,queue);
      put({...job,status:'loading',at:Date.now()});
    }
  }
  return queue;
}

export function requestGuardianScan(input:ScanTarget, mode:'manual'|'show'|'download'='download'):Promise<void> {
  const target={...input};
  const {userZomboidDir,modId,workshopId}=target;
  if (!userZomboidDir || !!modId===!!workshopId) return Promise.resolve();
  const key=scanKey(target);
  if(mode!=='download') pickScan(target,mode==='show');
  const inflight=pending.get(key);
  if(inflight) return inflight;
  const read=async()=>{
    try {
      const result=await invoke<ScanResult>('guardian_inspect_cmd',{userZomboidDir,modId:modId || null,workshopId:workshopId || null});
      put({key,target,status:'ready',result,at:Date.now()});
    } catch(error) {
      const code=String(error);
      put({key,target,status:code==='missing'||code==='busy'?code:'failed',at:Date.now()});
    } finally {
      pending.delete(key);
    }
  };
  queue=queue.then(read,read);
  pending.set(key,queue);
  put({key,target,status:'loading',at:Date.now()});
  return queue;
}
