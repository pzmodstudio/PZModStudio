import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createInstance} from 'i18next';
import {I18nextProvider} from 'react-i18next';
import {it,expect,vi} from 'vitest';
import type {LiveState} from './live';
import {GuardianLiveView,GuardianLiveDoctor,beforeError} from './LiveView';
import {liveWords} from './liveWords';

const base:LiveState={
  scope:'private path',enabled:false,available:true,storageError:false,status:'off',supported:false,partial:false,
  external:null,local:null,events:[],clips:[],start:null,end:null,
};
let snapshot=base;
vi.mock('./live',()=>({useGuardianLive:()=>snapshot,liveActions:{}}));

async function render(state:LiveState,lang='es',doctor=false) {
  const i18n=createInstance();
  await i18n.init({lng:lang,resources:{[lang]:{translation:{}}}});
  snapshot=state;
  const child=doctor?createElement(GuardianLiveDoctor,{onOpen:()=>{}}):createElement(GuardianLiveView);
  return renderToStaticMarkup(createElement(I18nextProvider,{i18n},child));
}

it('respects context order and stops across gaps and stale samples',()=>{
  const at=43000;
  expect(beforeError([{kind:'map',at:21000,count:1},{kind:'item_menu',at,count:1},{kind:'lua_error',at,count:1}],2).map(e=>e.kind)).toEqual(['item_menu']);
  expect(beforeError([{kind:'map',at,count:1},{kind:'gap',at,count:1},{kind:'java_error',at,count:1}],2)).toEqual([]);
});

for(const language of ['es','en','pt-BR','zh-CN','fr','de','ru']) {
  it('shows local counts and disclosure in '+language,async()=>{
    const w=liveWords(language);
    expect(Object.keys(w.event)).toHaveLength(24);
    const state:LiveState={...base,enabled:true,status:'running',supported:true,external:0,local:4,partial:true,
      events:[{kind:'world',count:1,at:10},{kind:'lua_error',count:3,at:11},{kind:'mark',count:1,at:12},{kind:'network',count:0,at:13}]};
    const html=await render(state,language);
    for(const value of [w.partial,w.scope,w.privacy,w.tcp,w.event.network,w.event.mark,w.event.lua_error,w.disable,w.save,w.mark]) expect(html).toContain(value);
    expect(html.indexOf(w.event.mark)).toBeLessThan(html.indexOf(w.event.world));
    expect(html).toContain('<b>0</b>');
    expect(html).not.toContain(state.scope);
    const summary=await render(state,language,true);
    expect(summary).toContain(w.event.lua_error);
    expect(summary).toContain(w.open);
    expect(summary).toContain(w.review);
    expect(summary).not.toContain(w.event.network);
  });
  it('describes captured stalls without attributing a cause in '+language,async()=>{
    const w=liveWords(language);
    const events:LiveState['events']=[{kind:'map',at:10000,count:1},{kind:'stall_wait',at:15000,count:1,duration:5000},{kind:'stall',at:97000,count:1,duration:87000}];
    const state={...base,events,clips:[{at:15000,automatic:true,events}]};
    expect(beforeError(events,2)).toEqual([events[0]]);
    const html=await render(state,language);
    for (const label of [w.event.stall_wait,w.event.stall,w.automatic,w.autoHint,w.around,'87 s']) expect(html).toContain(label);
    const summary=await render(state,language,true);
    expect(summary).toContain(w.stallHint);
    expect(summary).not.toContain(w.review);
  });
}
it('keeps saved clips available after clearing a timeline and disabling monitoring',async()=>{
  const w=liveWords('es');
  const html=await render({...base,clips:[{at:12000,events:[{kind:'game_files',count:3,at:11000}]}]});
  for(const value of [w.enable,w.empty,w.event.game_files,w.remove]) expect(html).toContain(value);
  expect(html).not.toContain(w.clear);
  expect(html).not.toContain(w.local);
});
it('keeps coverage warnings visible without treating changed files as a diagnosis',async()=>{
  const w=liveWords('es');
  const summary=await render({...base,storageError:true,events:[{kind:'zb_files',count:2,at:12}]},'es',true);
  expect(summary).toContain(w.partial);
  expect(summary).not.toContain(w.review);
  expect(await render({...base,available:false})).toContain(w.profile);
  expect(await render({...base,available:false},'es',true)).toBe('');
});

