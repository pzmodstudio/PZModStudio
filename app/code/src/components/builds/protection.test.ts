import {describe,it,expect} from 'vitest';
import {copiesText,protectionState,protectionWords} from './protection';
import type {GameBuildsView} from './gameBuilds';

describe('protection',()=>{
  it('covers all languages and recovery states',()=>{
    for (const lang of ['en','es','pt-BR','de','fr','ru','zh-CN']){
      const w=protectionWords(lang);
      expect(copiesText[lang.split('-')[0]].split('|')).toHaveLength(26);
      expect(new Set(['invalid','records','conflict','missing'].map(w.recovery)).size).toBe(4);
    }
  });
  it('only counts the same branch and build and distinguishes writes from a pending download',()=>{
    const v={steam:{mounted_branch:'public',build_id:'100',queued:true,updating:true,ready:false},frozen:[{branch:'public',build_id:'99'}]} as GameBuildsView;
    expect(protectionState(v)).toEqual({waiting:true,busy:false,copy:false});
    v.frozen[0].build_id='100';
    v.steam!.queued=false;
    expect(protectionState(v)).toEqual({waiting:false,busy:true,copy:true});
    v.frozen[0].branch='beta';
    expect(protectionState(v).copy).toBe(false);
  });
});
