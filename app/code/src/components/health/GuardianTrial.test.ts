import { expect, it } from 'vitest';
import { trialList } from './GuardianTrial';

const scope = { userZomboidDir: 'example', profileId: 'a', mods: ['one','two','three'] };
const snapshot = {profile_id:'a', fingerprint:'v1', complete:true, rows:[], baseline:null, trialExcluded:['two']};

it('keeps the order and never mutates the current profile', () => {
  expect(trialList(scope,snapshot,snapshot)).toEqual(['one','three']);
  expect(scope.mods).toEqual(['one','two','three']);
});

it('rejects a changed inventory, a different profile or a new exclusion plan', () => {
  for(const change of [{fingerprint:'v2'}, {profile_id:'b'}, {complete:false}, {trialExcluded:['three']}, {trialExcluded:null}]) {
    expect(trialList(scope,snapshot,{...snapshot,...change})).toBeNull();
  }
});
