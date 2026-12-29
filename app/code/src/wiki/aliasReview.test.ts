import { expect, it } from 'vitest';
import { learnOpen, learnSearch, localAliases, readLearn, reviseAlias, learnedTarget } from './wikiLearn';
import { wikiPages } from './wikiPages';
import { searchWiki } from './wikiSearch';

function memory(raw: string | null = null) {
  return { getItem: () => raw, setItem: (_: string, next: string) => { raw = next; } };
}

it('corrects a page to a setting, forgets it and restores it without overwriting other data', () => {
  const store = memory();
  learnSearch('Mi frase', 0, 100, store);
  learnOpen('monitor', 101, store);
  learnSearch('Otra', 0, 102, store);
  learnOpen('profiles', 103, store);
  const setting = 'setting:settings.test';
  expect(reviseAlias('Mi frase', 'monitor', setting, store)).toBe(true);
  expect(searchWiki(wikiPages('es'), [{id:'settings.test',label:'Test',where:'',terms:[]}], 'mi frase', 'es', readLearn(store))[0].key).toBe('settings.test');
  expect(reviseAlias('mi frase', setting, undefined, store)).toBe(true);
  expect(learnedTarget(readLearn(store), 'mi frase')).toBeUndefined();
  expect(reviseAlias('mi frase', undefined, setting, store)).toBe(true);
  expect(readLearn(store).learned).toEqual({ 'mi frase': setting, otra: 'profiles' });
  expect(readLearn(store).misses.otra).toBe(1);
});

it('removes legacy spellings and pending relearning of the same phrase', () => {
  const store = memory(JSON.stringify({ learned: { 'MÚSICA': 'profiles', musica: 'monitor' }, lastMiss: {q:'musica',at:1} }));
  expect(localAliases(readLearn(store))).toEqual([{query:'musica',target:'monitor'}]);
  expect(reviseAlias('música','monitor',undefined,store)).toBe(true);
  learnOpen('saves', 2, store);
  expect(readLearn(store).learned).toEqual({});
});

it('refuses stale edits, full storage, corrupt records and lost writes', () => {
  const store = memory(JSON.stringify({learned:{ xyz:'monitor' }}));
  expect(reviseAlias('xyz','saves','profiles',store)).toBe(false);
  expect(reviseAlias('xyz','monitor','profiles',{...store,setItem:()=>{throw Error();}})).toBe(false);
  expect(reviseAlias('xyz','monitor','profiles',{...store,setItem:()=>{}})).toBe(false);
  expect(reviseAlias('xyz',undefined,'profiles',memory('{'))).toBe(false);
  const full = memory(JSON.stringify({learned:Object.fromEntries(Array.from({length:200},(_,i)=>[i,'saves']))}));
  expect(reviseAlias('xyz',undefined,'monitor',full)).toBe(false);
  expect(readLearn(store).learned.xyz).toBe('monitor');
});
