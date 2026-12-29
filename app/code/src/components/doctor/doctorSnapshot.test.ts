import { expect, it } from 'vitest';
import type { HealthReport, ModInfo } from '../../types';
import { doctorSnapshot, toolWord } from './doctorSnapshot';
import { gptWords } from './chatGpt';

it('keeps local evidence and file names out of the profile tools', () => {
  const mods = [{ name:'A', mod_id:'A', enabled:true, dependencies:['B'], poster_url:'private', incompatible:['C'] }] as ModInfo[];
  const report = { incomplete:['api_lint'], issues:[
    { code:'file_conflict_on_purpose', severity:'info', state:'handled', mod_id:'A', related:['B'], fixes:[{action:'merge_files',relative_paths:['private']}], message:'private' },
    { code:'missing_mod', severity:'error', state:'act', mod_id:'A', related:[], params:{ file:'private' }, fixes:[{action:'open_workshop_page', workshop_id:'private'}] },
  ] } as HealthReport;
  const { data, ordered } = doctorSnapshot(mods,report);
  expect(ordered[0]).toBe(report.issues[1]);
  expect(data.incomplete).toBe(true);
  expect(data.mods[0].requires).toEqual(['B']);
  expect(data.findings[1]).toMatchObject({conflict:true,options:[]});
  expect(data.findings[0].options).toEqual(['open_workshop_page']);
  expect(JSON.stringify(data)).not.toContain('private');
});

it('names each read tool in all seven languages', () => {
  expect(Object.keys(gptWords)).toHaveLength(7);
  for (const words of Object.values(gptWords)) {
    for (const index of Object.values(toolWord)) expect(words[index]).toBeTruthy();
  }
});
