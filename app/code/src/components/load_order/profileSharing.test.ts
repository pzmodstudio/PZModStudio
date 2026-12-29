import { describe, it, expect } from 'vitest';
import type {ModInfo} from '../../types';
import {previewGroup} from './GroupTransfer';
import {candidates, verified} from './CollectionPrep';

const mod=(id:string, workshop_id?:string, dependencies:string[]=[]):ModInfo=>({mod_id:id,name:id,workshop_id,enabled:false,dependencies,load_order_index:0});
describe('profile groups',()=>{
  it('adds dependencies without changing the original preview input',()=>{
    const mods=[mod('Viewpoint','123',['ZombieBuddy']),mod('ZombieBuddy','456')];
    const plan=previewGroup(mods,['Viewpoint']);
    expect(plan.additions).toEqual(['ZombieBuddy','Viewpoint']);
    expect(mods.every(m=>!m.enabled)).toBe(true);
    expect(plan.missing).toEqual([]);
  });
  it('signals missing dependencies, missing members and local patches',()=>{
    const p=previewGroup([mod('Fix','321',['Base'])],['Fix','Absent','Z_PZModStudio_MergePatch']);
    expect(p.missing).toContain('Base');
    expect(p.missing).toContain('Absent');
    expect(p.protectedIds).toHaveLength(1);
  });
});
describe('Steam collection checklist',()=>{
  it('never includes private files, duplicate IDs or Studio packages',()=>{
    expect(candidates([mod('A','123'),mod('B','123'),mod('Local'),mod('Z_PZModStudio_Test','777'),mod('Bad','9999999999')])).toEqual({ids:['123'],excluded:['Local','Z_PZModStudio_Test','Bad']});
  });
  it('requires an explicit public result for the correct game',()=>{
    const items=[{}, {public_item:false},{banned:true},{is_collection:true},{is_project_zomboid:false},{found:false},{public_item:undefined}].map((extra,i)=>({workshop_id:String(i+1),found:true,is_project_zomboid:true,public_item:true,banned:false,is_collection:false,...extra}));
    const r=verified(['1','2','3','4','5','6','7','8'],items);
    expect(r.links).toEqual(['https://steamcommunity.com/sharedfiles/filedetails/?id=1']);
    expect(r.unavailable).toHaveLength(7);
  });
});
