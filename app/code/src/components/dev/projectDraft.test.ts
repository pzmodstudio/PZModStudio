import { expect, it } from 'vitest';
import { projectBlocks, withinLimits } from './projectDraft';

const first = '~~~pzmod 1/2 42/media/lua/shared/Base.lua\r\nlocal x = 2\r\n~~~';
const second = '~~~pzmod 2/2 42/media/maps/New Town/map.info\ntitle=New Town\n~~~';

it('keeps paths and file boundaries with explanatory prose', () => {
  expect(projectBlocks([first, 'next', second].join('\n'))).toEqual([
    {path:'42/media/lua/shared/Base.lua',content:'local x = 2'},
    {path:'42/media/maps/New Town/map.info',content:'title=New Town'}
  ]);
});

it('rejects missing, repeated, out of order and incomplete project parts', () => {
  for (const reply of [first, second, first+'\n'+first, first+'\n'+second.slice(0,-1), first+'\n'+second.replace('2/2','2/3'),first+'\n'+second+'\n'+first]) {
    expect(projectBlocks(reply)).toEqual([]);
  }
});

it('does not import nested examples or plain Lua as a project', () => {
  expect(projectBlocks('~~~~markdown\n'+first+'\n'+second+'\n~~~~')).toBeUndefined();
  expect(projectBlocks('~~~lua\nprint(1)\n~~~')).toBeUndefined();
});

it('checks combined size without dropping any files', () => {
  const file = {path:'x',content:'a'.repeat(16000)};
  expect(withinLimits(Array(4).fill(file))).toBe(true);
  expect(withinLimits(Array(5).fill(file))).toBe(false);
  expect(withinLimits(Array(17).fill({...file,content:'x'}))).toBe(false);
});
