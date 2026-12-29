import { it, expect } from 'vitest';
import { chooseModel } from './chatGpt';
import { guidedIssues, localVoice, recent, nextTurn, openSession } from './Dialogue';
import type { HealthReport } from '../../types';
import { clampAvatar } from './FloatingDoctor';

it('guides only on current findings the player can act on',()=>{
  const report={issues:[{state:'act'}, {severity:'warning'}, {state:'handled',severity:'error'}, {state:'info'}]} as HealthReport;
  expect(guidedIssues(report)).toEqual({act:[report.issues[0]], recommended:[report.issues[1]]});
  expect(guidedIssues(report,true)).toBeNull();
  expect(guidedIssues({...report,partial:true})).toBeNull();
  expect(guidedIssues(null)).toBeNull();
});
it('keeps the most recent four complete exchanges in budget',()=>{
  const turns=Array.from({length:7},(_,n)=>({question:'question '+n,reply:'test'}));
  expect(JSON.parse(recent(turns,8000))).toEqual(turns.slice(-4));
  expect(recent(turns,1)).toBe('');
  expect(recent([...turns,{question:'q',reply:'r'.repeat(4600)}],7900)).toBe('');
  expect(recent([],8000)).toBe('');
});
it('prefers installed voices for the region and never substitutes a cloud voice',()=>{
  const voices=[{lang:'es-AR',localService:false},{lang:'es-ES',localService:true},{lang:'es-AR',localService:true}] as SpeechSynthesisVoice[];
  expect(localVoice(voices,'es-AR')).toBe(voices[2]);
  expect(localVoice(voices,'es')).toBe(voices[1]);
  expect(localVoice(voices,'ru')).toBeUndefined();
  expect(localVoice([voices[0]],'es')).toBeUndefined();
});
it('keeps the avatar above the taskbar on resize',()=>{
  const r={x:200,y:60,w:700,h:500};
  expect(clampAvatar({x:1200,y:900},r)).toEqual({x:826,y:484});
  expect(clampAvatar({x:0,y:0},r)).toEqual({x:200,y:60});
});
it('keeps only complete turns and excludes model metadata from following requests',()=>{
  const turns=Array.from({length:30},(_,i)=>({question:String(i),reply:'ok'}));
  const next=nextTurn(turns,{question:'30',reply:'last',model:'example',effort:'high'});
  expect(next).toHaveLength(30);
  expect(next[0]).toEqual(turns[1]);
  expect(JSON.parse(recent(next,8000)).at(-1)).toEqual({question:'30',reply:'last'});
  const archived=turns.slice(0,8).map(t=>[t]);
  const opened=openSession(next,archived,3);
  expect(opened.selected).toEqual(archived[3]);
  expect(opened.archive).toHaveLength(8);
  expect(opened.archive[0]).toEqual(next);
  expect(opened.archive).not.toContain(archived[3]);
  expect(openSession(next,archived).archive).toHaveLength(8);
});

it('requires a new selection when the chosen model or effort disappears',()=>{
  const models=[{id:'test',name:'Test',primary:true,efforts:['low','medium'],defaultEffort:'low'}];
  expect(chooseModel(models,'','').selected?.id).toBe('test');
  expect(chooseModel(models,'test','medium').effort).toBe('medium');
  expect(chooseModel(models,'previous','low').unavailable).toBe(true);
  expect(chooseModel(models,'test','high').unavailable).toBe(true);
  expect(chooseModel([],'','').unavailable).toBe(true);
});
