import { expect, it } from 'vitest';
import { applyProposal, buildPrompt, changes, selectAll, selectedContext } from './labProposal';

const a={path:'42/media/lua/client/A.lua',content:'local a=1\nprint(hello)\nprint(a)'};
const b={path:'42/media/lua/shared/B.lua',content:'private content'};
const c='42/media/lua/shared/C.lua';
const files=[a,b];
const all=selectAll(files);
const part={[a.path]:{start:2,end:2}};
const remove='PZMS_REMOVE_FILE';
const block=(path:string,body:string,number='1/1')=>'~~~pzmod '+number+' '+path+'\n'+body+'\n~~~';
const rename=block(a.path,remove,'1/2')+'\n'+block(c,a.content,'2/2');

it('limits the prompt to selected file contents, matching diagnostics and the saved note if shared',()=>{
  const data={files,issues:[{path:b.path,message:'hidden'}],report:{state:'errors' as const,errors:[{file:'A.lua',line:2,error:'known',count:1},{file:'B.lua',line:1,error:'hidden',count:1}]}};
  const preview=buildPrompt(data,part,'fix test','',false);
  for(const value of ['print(hello)','known','fix test']) expect(preview).toContain(value);
  for(const value of ['private content','hidden','local a=','B.lua','project memory']) expect(preview).not.toContain(value);
  expect(buildPrompt(data,part,'','project memory',false)).toContain('project memory');
});

it('fits an excerpt of a large file into the prompt and preserves surrounding lines when editing',()=>{
  const big={...a,content:'x'.repeat(10000)+'\nprint(hello)\nprint(a)'};
  const data={files:[big,b],issues:[]};
  expect(buildPrompt(data,selectAll(data.files),'','',false).length).toBeGreaterThan(8000);
  expect(buildPrompt(data,part,'','',false).length).toBeLessThan(8000);
  expect(applyProposal(data.files,part,block(a.path,'print("ok")'),false)).toEqual([{...big,content:big.content.replace('print(hello)','print("ok")')},b]);
  for(const end of [0,1,2.5,4]) expect(selectedContext(files,{[a.path]:{start:2,end}})).toEqual([]);
});

it('requires explicit approval for additions, removals and moves, including a complete source',()=>{
  for(const reply of [block(a.path,remove),block(c,'print(1)'),rename]) expect(applyProposal(files,all,reply,false)).toBeUndefined();
  expect(applyProposal(files,part,rename,true)).toBeUndefined();
  expect(applyProposal(files,all,rename,true)).toEqual([b,{path:c,content:a.content}]);
  expect(applyProposal(files,all,block(a.path,remove),true)).toEqual([b]);
  expect(applyProposal(files,all,block(c,'print(1)'),true)).toHaveLength(3);
});

it('does not let GPT silently remove the last file, edit an excluded file or submit ambiguous changes',()=>{
  expect(applyProposal([a],all,block(a.path,remove),true)).toBeUndefined();
  expect(applyProposal(files,part,block(b.path,'print(0)'),true)).toBeUndefined();
  expect(applyProposal(files,all,block(c,'x','1/2')+'\n'+block(c.toLowerCase(),'y','2/2'),true)).toBeUndefined();
  expect(applyProposal(files,all,block(a.path,a.content),false)).toBeUndefined();
  expect(applyProposal(files,all,block(c,'x','1/2'),true)).toBeUndefined();
});

it('reviews changes by path even when files move around in the draft',()=>{
  expect(changes(files,[b,a])).toHaveLength(0);
  expect(changes(files,[{...b,content:'changed'},{...a,path:c}]).map(r=>[r.path,r.kind])).toEqual([[a.path,'removed'],[b.path,'modified'],[c,'added']]);
});

