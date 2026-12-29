import { useSyncExternalStore } from 'react';
import { invoke } from '@tauri-apps/api/core';

const kinds = ['start','stop','menu','world','zb_excluded','lua_error','java_error','network','mark','gap','game_files','data_files','zb_files','inventory','loot','item_menu','world_menu','map','pause','vehicle','play','zb_path','stall_wait','stall'] as const;
export type LiveEvent = { at:number; kind:typeof kinds[number]; count:number; duration?:number };
type Clip = { at:number; events:LiveEvent[]; automatic?:boolean };
type ProcessReport = { launcher:boolean;active:boolean;game_seen:boolean;descendants:number;peak_external:number|null;partial:boolean;started:number };
export type LiveState = {
  tracking?:ProcessReport;
  scope:string; enabled:boolean; available:boolean; storageError:boolean;
  status:'off'|'waiting'|'running'|'multiple'|'error'|'ended';
  supported:boolean; partial:boolean; external:number|null; local:number|null;
  events:LiveEvent[]; clips:Clip[]; start:number|null; end:number|null;
};
type Sample = { supported:boolean; clients:number; pid:number|null; started:number|null; external:number|null; local:number|null;tracking?:ProcessReport };
type Observation = { cursor:unknown; events:LiveEvent[]; partial:boolean; reset:boolean; modifiedMs:number };
const empty:LiveState = { scope:'',available:false,enabled:false,storageError:false,status:'off',supported:false,partial:false,external:null,local:null,events:[],clips:[],start:null,end:null };
let state = empty;
let generation = 0;
let timer: number | undefined;
const listeners = new Set<()=>void>();
const subscribe = (notify:()=>void) => { listeners.add(notify); return () => { listeners.delete(notify); }; };
export const readLive = () => state;
export const useGuardianLive = () => useSyncExternalStore(subscribe, readLive, readLive);

function eventsFrom(data:unknown) {
  if (!Array.isArray(data)) return [];
  return data.slice(-300).flatMap((e):LiveEvent[] => e && kinds.includes(e.kind) && Number.isSafeInteger(e.at) && Number.isSafeInteger(e.count) && e.count>=0
    ? [{kind:e.kind,at:e.at,count:e.count,...((e.kind==='stall'||e.kind==='stall_wait') && Number.isSafeInteger(e.duration) && e.duration>=5000 && e.duration<=86400000 ? {duration:e.duration} : {})}] : []);
}

function restore(scope:string):LiveState {
  if (!scope) return empty;
  const base = {...empty,scope,available:true};
  try {
    const data = JSON.parse(localStorage.getItem(scope) || '{}');
    const events = eventsFrom(data.events);
    const clips:Clip[] = Array.isArray(data.clips) ? data.clips.slice(0,10).filter((c:Clip)=>Number.isSafeInteger(c?.at)).map((c:Clip)=>({at:c.at,events:eventsFrom(c.events),automatic:c.automatic===true})) : [];
    const enabled = data.enabled === true;
    const start = Number.isSafeInteger(data.start) ? data.start : null;
    const end = Number.isSafeInteger(data.end) ? data.end : null;
    return {...base,enabled,events,clips,start,end,partial:data.partial===true || (!!start && !end),status:enabled ? end ? 'ended':'waiting':'off'};
  } catch { return {...base,storageError:true}; }
}

function update(patch:Partial<LiveState>, save=false) {
  state = {...state,...patch};
  if (save && state.scope) {
    const {enabled,events,clips,partial,start,end}=state;
    try {
      localStorage.setItem(state.scope,JSON.stringify({enabled,events,clips,partial,start,end}));
      if (state.storageError) state={...state,storageError:false};
    } catch { state={...state,storageError:true}; }
  }
  listeners.forEach(fn=>fn());
}

let capture:{at:number;until:number}|undefined;
const clipLimit=600000;

function add(events:LiveEvent[], patch:Partial<LiveState>={}, allowAuto=true) {
  const all=[...state.events];
  let clips=state.clips;
  for (const event of events) {
    const {kind,at}=event;
    if (kind==='gap') capture=undefined;
    const signal=kind==='stall'||kind==='stall_wait';
    if (signal) {
      const previous=[...all].reverse().find(e=>e.kind==='stall'||e.kind==='stall_wait'||e.kind==='gap');
      if (previous?.kind===kind && at>=previous.at && at-previous.at<5000) continue;
    }
    if (capture && (at>capture.until || at<capture.at || at-capture.at>clipLimit)) capture=undefined;
    if (capture) {
      const key=capture.at;
      if (signal) capture.until=at+(kind==='stall_wait'?clipLimit:20000);
      clips=clips.map(c=>c.at===key ? {...c,events:[...c.events,event].slice(-300)} : c);
    } else if (signal && allowAuto && state.enabled && clips.length<10 && clips.filter(c=>c.automatic).length<3 && !clips.some(c=>c.at===at)) {
      const recent:LiveEvent[]=[];
      const since=at-20000-Math.min(event.duration??0,clipLimit);
      for (let i=all.length-1;i>=0 && recent.length<299;i--) {
        const e=all[i];
        if (e.at<since || e.kind==='gap' || e.kind==='stop') break;
        recent.unshift(e);
      }
      clips=[{at,automatic:true,events:[...recent,event]},...clips];
      capture={at,until:at+(kind==='stall_wait'?clipLimit:20000)};
    }
    if (kind==='stop') capture=undefined;
    all.push(event);
  }
  update({...patch,clips,events:all.slice(-300),partial:state.partial || !!patch.partial || all.length>300},true);
}

function stop() {
  if (state.enabled && folder) void invoke('guardian_reset_tracking_cmd').catch(()=>{});
  capture=undefined;
  generation++;
  window.clearTimeout(timer);
}

let folder='';
let owner: { key:string; scope:string } | undefined;
export function watchGuardianLive(dir:string, profileId?:string|null) {
  stop();
  folder=dir;
  update({...restore(dir && profileId ? 'pz.guardian.live.'+JSON.stringify([dir,profileId]) : ''),tracking:undefined});
  if (state.enabled) poll();
  return () => { stop(); folder=''; };
}

function poll() {
  const ticket=++generation;
  const valid=()=>ticket===generation;
  let processKey='';
  let cursor:unknown=null;
  let seen=false;
  let lastCheck=0;
  let pendingEnd=0;
  let interrupted=false;
  async function log(now:number) {
    try {
      const obs=await invoke<Observation>('guardian_observations_cmd',{userZomboidDir:folder,cursor,tailOnly:false});
      if (!valid() || !state.start) return;
      if (!cursor && obs.modifiedMs < state.start) return;
      const lost = obs.partial || (seen && obs.reset);
      const allowAuto=!lost && (seen || now-state.start<=10000);
      seen=true;
      cursor=obs.cursor;
      if (lost || obs.events.length) add([...(lost ? [{kind:'gap' as const,count:1,at:now}] : []), ...eventsFrom(obs.events.map(e=>({...e,at:now})))],{partial:lost},allowAuto);
    } catch {
      if (valid() && seen && !state.partial) add([{at:now,kind:'gap',count:1}],{partial:true});
    }
  }
  async function tick() {
    if (!valid()) return;
    try {
      const s = await invoke<Sample>('guardian_live_cmd',{scope:state.scope});
      if (!valid()) return;
      if (state.tracking || s.tracking) update({tracking:s.tracking});
      const now=Date.now();
      const key=s.clients===1 && s.pid && s.started ? s.pid+'-'+s.started : '';
      if (!key) {
        if (s.clients>0) {
          interrupted=true;
          update({supported:s.supported,status:s.clients>1?'multiple':'error',external:null,local:null,partial:true});
          return;
        }
        owner=undefined;
        if (processKey) {
          if (!interrupted) await log(now);
          if (!valid()) return;
          add([{kind:'stop',at:now,count:1}],{status:'ended',end:now,external:null,local:null,partial:!seen || interrupted});
          processKey='';
          pendingEnd=now;
        } else if (state.start && !state.end) {
          update({end:state.events[state.events.length-1]?.at ?? state.start,partial:true},true);
        }
        const status=state.end?'ended':'waiting';
        if (state.status!==status || state.supported!==s.supported) update({status,supported:s.supported});
        if (pendingEnd && state.start && now-pendingEnd<30000) {
          const files=await invoke<Record<string,number>|null>('guardian_changes_cmd',{userZomboidDir:folder,start:state.start,end:pendingEnd}).catch(()=>null);
          if (!valid()) return;
          if (files) {
            pendingEnd=0;
            add((['game_files','data_files','zb_files'] as const).flatMap(kind=>files[kind]>0?[{kind,count:files[kind],at:state.end!}]:[]));
          }
        }
        return;
      }
      if (owner?.key===key && owner.scope!==state.scope) {
        update({status:'error',partial:true,external:null,local:null});
        return;
      }
      owner={key,scope:state.scope};
      if (key!==processKey) {
        capture=undefined;
        const start=s.started!*1000;
        const resumed=state.start===start && !state.end;
        processKey=key;
        cursor=null;
        seen=false;
        pendingEnd=0;
        lastCheck=0;
        interrupted=false;
        const events:LiveEvent[]=resumed?[...state.events,{kind:'gap',at:now,count:1}]:[{kind:'start',at:start,count:1}];
        update({start,end:null,events:events.slice(-300),status:'running',external:null,local:null,partial:resumed || now-start>10000},true);
        if (resumed) {
          const tail=await invoke<Observation>('guardian_observations_cmd',{userZomboidDir:folder,cursor:null,tailOnly:true}).catch(()=>null);
          if (!valid()) return;
          if (tail) cursor=tail.cursor;
        }
      }
      if (interrupted || (lastCheck && now-lastCheck>12000)) {
        add([{kind:'gap',count:1,at:now}],{partial:true});
        if (interrupted) {
          const tail=await invoke<Observation>('guardian_observations_cmd',{userZomboidDir:folder,cursor:null,tailOnly:true}).catch(()=>null);
          if (!valid()) return;
          cursor=tail?.cursor ?? null;
        }
        interrupted=false;
      }
      lastCheck=now;
      const network=s.external!==null && state.external!==s.external;
      const patch:Partial<LiveState>={status:'running',supported:s.supported,external:s.external,local:s.local,partial:state.partial || (s.supported && s.external===null)};
      if (network) add([{kind:'network',at:now,count:s.external!}],patch);
      else update(patch);
      await log(now);
      if (valid() && !seen && now-state.start!>15000 && !state.partial) update({partial:true},true);
    } catch {
      if (valid()) {
        interrupted=true;
        update({status:'error',external:null,local:null,partial:true});
      }
    } finally {
      if (valid()) timer=window.setTimeout(tick,processKey?2500:4000);
    }
  }
  void tick();
}

export const liveActions={
  enable(enabled:boolean) {
    if (!state.available || state.enabled===enabled) return;
    stop();
    update({enabled,status:enabled?'waiting':'off',partial:state.partial || state.status==='running',external:null,local:null,tracking:undefined},true);
    if (enabled) poll();
  },
  mark() {
    if (state.status!=='running') return false;
    add([{kind:'mark',at:Date.now(),count:1}]);
    return !state.storageError;
  },
  clip() {
    if (!state.start || (!state.end && state.status!=='running') || state.clips.length>=10) return false;
    const at=state.end ?? Date.now();
    const events=state.events.filter(e=>e.at>=at-60000 && e.at<=at);
    if (!events.length || state.clips.some(c=>c.at===at)) return false;
    update({clips:[{at,events},...state.clips]},true);
    return !state.storageError;
  },
  clear() {
    if (state.tracking && !state.tracking.active) {
      void invoke('guardian_reset_tracking_cmd').catch(()=>{});
      update({tracking:undefined});
    }
    capture=undefined;
    const recording=state.enabled && !!state.start && !state.end;
    update({events:[],partial:recording,...(recording?{}:{start:null,end:null,status:state.enabled?'waiting':'off'})},true);
  },
  removeClip(at:number) {
    if (capture?.at===at) capture=undefined;
    update({clips:state.clips.filter(c=>c.at!==at)},true);
  },
};
