import { describe,expect,it } from 'vitest';
import type { GuardianReview, GuardianRow } from './GuardianPanel';
import { compareShare, maxShareBytes, shareInventory, shareText } from './GuardianShareData';
import { guardianShareWords } from './GuardianShareWords';

const hash = 'a'.repeat(64);
const row: GuardianRow = {
  id: 'Weather', name: 'Personal name', kind: 'jar', file: '42.23/media/java/client/Weather.jar',
  chain: ['PrivateMod', 'Weather'], state: 'changed', hash, previous: 'b'.repeat(64),
};
const review: GuardianReview = {
  profile_id:'test-profile', fingerprint:'private-fingerprint', baseline:123, complete:true, rows:[row],
};
const local = shareInventory(review);
const tuple = [row.id, row.file, hash];
const payload = (entries:unknown[], complete=true) => JSON.stringify(['PZMS-Guardian/1', complete, entries]);

describe('Guardian shared inventory', () => {
  it('only copies current mod IDs, relative paths and hashes', () => {
    const actual = shareInventory({...review, rows:[row,
      {...row, kind:'loader',id:'@game',file:'ZombieBuddy.jar'},
      {...row,kind:'native',file:'common/Support.so'},
      {...row,state:'removed',file:'Old.jar',hash:null},
    ]});
    expect(shareText(actual)).toBe(payload([tuple,['Weather','common/Support.so',hash]]));
    expect(compareShare(actual, shareText(actual)!)).toEqual({complete:true,empty:false,differences:[]});
  });
  it('compares current files without interpreting clipboard contents', () => {
    const theirs = payload([[...tuple.slice(0,2),'c'.repeat(64)],['Friend','Extra.jar',hash]]);
    const plus = shareInventory({...review,rows:[row,{...row,file:'Mine.jar'}]});
    expect(compareShare(plus,theirs)?.differences.map(d=>d.state)).toEqual(['changed','local','other']);
    expect(compareShare(local,payload([tuple],false))?.complete).toBe(false);
    expect(compareShare(shareInventory({...review,rows:[]}),payload([]))?.empty).toBe(true);
  });
  it('excludes unverifiable files and signals missing evidence', () => {
    const unsafe = shareInventory({...review,rows:[{...row,hash:null},{...row,file:'Users/Someone/Bad.jar'},{...row,id:'../Private'}]});
    expect(shareText(unsafe)).toBe(payload([],false));
    expect(compareShare(unsafe, payload([]))?.complete).toBe(false);
  });
  it('rejects paths, unsafe IDs, malformed hashes, repeated rows and extra fields', () => {
    for (const file of ['../x.jar','C:/Users/x.jar','/abs.jar','file:///x.jar','media/java/../x.jar','media/java/example.html','\\host\\x.jar','abc.jar?url','https://a.jar','con.dll','dir/x.jar','\u202ex.jar']) {
      expect(compareShare(local,payload([['x',file,hash]]))).toBeNull();
    }
    for(const entries of [[tuple,tuple],[['@game','abc.jar',hash]],[['https://x','a.jar',hash]],[[...tuple,'extra']],[['a','a.jar','bad']],[[null,'a.jar',hash]],['text']]){
      expect(compareShare(local,payload(entries))).toBeNull();
    }
  });
  it('rejects unrecognized versions, malformed data and size violations', () => {
    for(const input of ['{}','null','[','["PZMS-Guardian/2",true,[]]','["PZMS-Guardian/1",1,[]]',payload([tuple])+' '.repeat(maxShareBytes),payload(Array.from({length:1025},(_,i)=>[String(i),'a.jar',hash]))]){
      expect(compareShare(local,input)).toBeNull();
    }
  });
  it('offers all seven languages', () => {
    const languages=['en','es','de','fr','ru','zh-CN','pt-BR'];
    expect(new Set(languages.map(lang=>guardianShareWords(lang).title)).size).toBe(languages.length);
  });
});
