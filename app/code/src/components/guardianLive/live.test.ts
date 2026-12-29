import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { liveActions, readLive, watchGuardianLive } from './live';

const call=vi.hoisted(()=>vi.fn());
vi.mock('@tauri-apps/api/core',()=>({invoke:call}));
const disk=new Map<string,string>();
const now=1700000000000;
const sample={clients:1,pid:10,started:now/1000,supported:true,external:1,local:2};
let clients=1;
let modifiedMs=now;
let stop:()=>void;
beforeEach(()=>{
  vi.useFakeTimers();
  vi.setSystemTime(now);
  vi.stubGlobal('window',globalThis);
  disk.clear();
  vi.stubGlobal('localStorage',{getItem:(k:string)=>disk.get(k),setItem:(k:string,v:string)=>disk.set(k,v)});
  clients=1;
  modifiedMs=now;
  call.mockReset().mockImplementation(async (cmd:string,args)=>{
    if (cmd==='guardian_reset_tracking_cmd') return;
    if (cmd==='guardian_live_cmd') return {...sample,clients};
    if (cmd==='guardian_changes_cmd') return {game_files:3,data_files:0,zb_files:1};
    return {cursor:{offset:1},modifiedMs,partial:false,reset:false,events:args.cursor || args.tailOnly ? [] : [{kind:'lua_error',count:8,secret:'never persist'}]};
  });
  stop=watchGuardianLive('folder','A');
});
afterEach(async()=>{
  clients=0;
  stop();
  stop=watchGuardianLive('folder','cleanup');
  liveActions.enable(true);
  await vi.advanceTimersByTimeAsync(0);
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('only samples with consent and keeps clips separate across restarts and profiles',async()=>{
  expect(call).not.toHaveBeenCalled();
  liveActions.enable(true);
  await vi.advanceTimersByTimeAsync(3000);
  expect(readLive().events.map(e=>e.kind)).toEqual(['start','network','lua_error']);
  expect(liveActions.mark()).toBe(true);
  expect(liveActions.clip()).toBe(true);
  expect([...disk.values()].join('')).not.toContain('never persist');
  liveActions.clear();
  expect(readLive().events).toEqual([]);
  stop();
  stop=watchGuardianLive('folder','B');
  expect(readLive().enabled).toBe(false);
  expect(readLive().clips).toEqual([]);
  liveActions.enable(true);
  await vi.advanceTimersByTimeAsync(0);
  expect(readLive().status).toBe('error');
  stop();
  stop=watchGuardianLive('folder','A');
  expect(readLive().clips[0].events.slice(-1)[0]?.kind).toBe('mark');
  liveActions.removeClip(readLive().clips[0].at);
  expect(readLive().clips).toEqual([]);
});

it('filters stale console content and records final file counts once',async()=>{
  modifiedMs=now-1000;
  liveActions.enable(true);
  await vi.advanceTimersByTimeAsync(2500);
  expect(readLive().events.some(e=>e.kind==='lua_error')).toBe(false);
  modifiedMs=now;
  await vi.advanceTimersByTimeAsync(2500);
  clients=0;
  await vi.advanceTimersByTimeAsync(8000);
  expect(readLive().status).toBe('ended');
  expect(readLive().events.map(e=>e.kind)).toEqual(['start','network','lua_error','stop','game_files','zb_files']);
  expect(liveActions.clip()).toBe(true);
  liveActions.clear();
  await vi.advanceTimersByTimeAsync(5000);
  expect(readLive().events).toEqual([]);
});

it('stops when two clients overlap and never stores late replies after opt out',async()=>{
  clients=2;
  liveActions.enable(true);
  await vi.advanceTimersByTimeAsync(500);
  expect(readLive().status).toBe('multiple');
  expect(call).toHaveBeenCalledTimes(1);
  liveActions.enable(false);
  expect(call).toHaveBeenLastCalledWith('guardian_reset_tracking_cmd');
  call.mockReturnValueOnce(Promise.resolve(sample));
  liveActions.enable(true);
  liveActions.enable(false);
  await vi.advanceTimersByTimeAsync(5000);
  expect(readLive().events).toEqual([]);
  expect(readLive().status).toBe('off');
});

it('only shows the process report in the active profile after consent',async()=>{
  const tracking={launcher:true,active:true,game_seen:true,descendants:2,peak_external:1,partial:false,started:now/1000};
  call.mockResolvedValueOnce({...sample,tracking});
  liveActions.enable(true);
  await vi.advanceTimersByTimeAsync(0);
  expect(readLive().tracking).toEqual(tracking);
  expect(call).toHaveBeenCalledWith('guardian_live_cmd',{scope:readLive().scope});
  stop();
  stop=watchGuardianLive('folder','B');
  expect(readLive().tracking).toBeUndefined();
  expect([...disk.values()].join('')).not.toContain('descendants');
});

it('limits the timeline and excludes older events from a clip',async()=>{
  liveActions.enable(true);
  await vi.advanceTimersByTimeAsync(62000);
  for(let n=0;n<302;n++)liveActions.mark();
  expect(readLive().events).toHaveLength(300);
  expect(readLive().partial).toBe(true);
  expect(liveActions.clip()).toBe(true);
  expect(readLive().clips[0].events.every(e=>e.kind==='mark')).toBe(true);
});

it('keeps one bounded automatic clip around a stall with two recovery sources', async()=>{
  let events:unknown[]=[];
  call.mockImplementation(async(cmd:string)=>cmd==='guardian_live_cmd'?{...sample,clients}:{cursor:{offset:1},modifiedMs,events:events.splice(0)});
  liveActions.enable(true);
  await vi.advanceTimersByTimeAsync(30000);
  events.push({kind:'inventory',count:1},{kind:'stall_wait',duration:5000,count:1});
  await vi.advanceTimersByTimeAsync(30000);
  events.push({kind:'stall',duration:31000,count:1,secret:'private'});
  await vi.advanceTimersByTimeAsync(2500);
  events.push({kind:'stall',duration:31005,count:1},{kind:'map',count:1});
  await vi.advanceTimersByTimeAsync(25000);
  liveActions.mark();
  expect(readLive().clips).toHaveLength(1);
  const clip=readLive().clips[0];
  expect(clip.automatic).toBe(true);
  expect(clip.events.map(e=>e.kind)).toEqual(['inventory','stall_wait','stall','map']);
  expect(JSON.stringify(clip)).not.toContain('private');
  expect(clip.events[2].duration).toBe(31000);
  for(let i=0;i<4;i++){
    events.push({kind:'stall',duration:7100,count:1});
    await vi.advanceTimersByTimeAsync(25000);
  }
  expect(readLive().clips).toHaveLength(3);
  expect(liveActions.clip()).toBe(true);
  expect(readLive().clips).toHaveLength(4);
  liveActions.clear();
  stop();
  stop=watchGuardianLive('folder','A');
  expect(readLive().clips[3]).toEqual(clip);
});
