import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createInstance} from 'i18next';
import {I18nextProvider} from 'react-i18next';
import {describe,it,expect,vi} from 'vitest';
import {GuardianScanDetails} from './GuardianScan';
import {needsReview, requestGuardianScan, scanDownloads, scanView, type ScanEntry} from './GuardianScanStore';
import {scanWords} from './GuardianScanWords';

const invoke=vi.hoisted(()=>vi.fn());
it('shares the catalog per batch and keeps individual missing items separate', async()=>{
  invoke.mockReset().mockImplementation(async (_, {workshopIds})=>Object.fromEntries(workshopIds.map((id:string)=>[id,id==='5'?'missing':{complete:true,mods:[]}])));
  const ids=Array.from({length:30},(_,n)=>String(n+1));
  const job=scanDownloads('batch', [...ids, '2','x']);
  scanDownloads('batch', ids);
  await job;
  expect(invoke).toHaveBeenCalledTimes(2);
  expect(scanView('batch').records).toHaveLength(30);
  expect(scanView('batch').records.filter(needsReview).map(r=>r.target.workshopId)).toEqual(['5']);
  invoke.mockReset();
});
vi.mock('@tauri-apps/api/core',()=>({invoke}));
const resources=import.meta.glob('../../locales/*.json',{eager:true,import:'default'});
const mod:ScanEntry={
  name:'Test',id:'Test',workshopId:'111',source:'workshop',shadowed:true,
  complete:true,files:3,hash:'abc123',changed:true,baseline:1730000000,engine:'test',
  capabilities:['java_network'],added:['java_network'],removed:['java_input'],hosts:['server.example'],
  evidence:[{rule:'java_network',capability:'java_network',risk:'medium',file:'code.jar',line:null}],
};
describe('Guardian static reports',()=>{
  for(const lang of ['en','es','pt-BR','de','fr','ru','zh-CN']){
    it('shows evidence without claiming execution in '+lang,async()=>{
      const translation=resources['../../locales/'+lang+'.json'] as {backendText:{fragments:Record<string,string>}};
      const i18n=createInstance();
      await i18n.init({lng:lang,resources:{[lang]:{translation}}});
      const render=(e:ScanEntry)=>renderToStaticMarkup(createElement(I18nextProvider,{i18n},
        createElement(GuardianScanDetails,{entry:e, complete:e.complete})));
      const w=scanWords(lang);
      const html=render(mod);
      for(const text of [translation.backendText.fragments.java_network,translation.backendText.fragments.java_input,
        w.sources[3],w.risks[1],w.report[5],w.report[6],w.report[7],'code.jar','server.example']) expect(html).toContain(text);
      expect(html).not.toContain('href=');
      const partial=render({...mod,complete:false,truncated:true});
      expect(partial).toContain(w.status[4]);
      expect(partial).toContain(w.flags[1]);
      expect(partial).not.toContain(w.report[5]);
      expect(render({...mod,baseline:null})).not.toContain(w.report[5]);
    });
  }
  it('coalesces concurrent requests but rechecks every deliberate inspection and keeps targets separate',async()=>{
    const target={userZomboidDir:'dir-one',workshopId:'111'};
    invoke.mockResolvedValue({complete:true,mods:[mod]});
    await Promise.all([requestGuardianScan(target),requestGuardianScan(target,'show')]);
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith('guardian_inspect_cmd',{...target,modId:null});
    await requestGuardianScan(target,'show');
    await requestGuardianScan(target,'manual');
    expect(invoke).toHaveBeenCalledTimes(3);
    expect(scanView(target.userZomboidDir).records).toHaveLength(1);
    expect(scanView('dir-two').records).toHaveLength(0);
  });
  it('keeps early warnings across a batch, serializes downloads and recovers from failures',async()=>{
    let running=0,peak=0;
    invoke.mockImplementation(async(_cmd,{workshopId})=>{
      peak=Math.max(peak,++running);
      await Promise.resolve();
      running--;
      if(workshopId==='1')throw 'missing';
      return {complete:true,mods:[mod]};
    });
    const userZomboidDir='batch';
    await Promise.all(Array.from({length:30},(_,i)=>requestGuardianScan({userZomboidDir,workshopId:String(i+1)})));
    expect(peak).toBe(1);
    const view=scanView(userZomboidDir);
    expect(view.records.filter(needsReview)).toHaveLength(30);
    expect(view.records[29].status).toBe('missing');
    expect(view.records[0].status).toBe('ready');
    expect(view.focus).toBe(0);
  });
});
