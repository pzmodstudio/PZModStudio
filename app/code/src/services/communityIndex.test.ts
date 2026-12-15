import { describe, expect, it } from 'vitest';
import type { CommunityIndex, CommunityRegistry } from '../types';
import { hasWorkshopId, registriesForItem } from './communityIndex';

const reg = (over: Partial<CommunityRegistry>): CommunityRegistry => ({ id: 'X', authors: [], builds: [], requires: [], incompatible: [], load_after: [], issues: [], ...over });

describe('registriesForItem', () => {
  it('finds a registry by its Workshop id, its other items and its ficha, as the Rust side does', () => {
    const old = reg({ id: 'Old', workshop_id: '1' });
    const moved = reg({ id: 'Moved', workshop_id: '2', workshop_ids: ['2', '3'] });
    const ficha = reg({ id: 'Ficha', workshop_id: '4', ficha: { schema: 1, workshop_ids: { value: ['4', '5'], prov: { by: 'workshop' } } } });
    const index: CommunityIndex = { version: 1, updated: null, mods: { Old: old, Moved: moved, Ficha: ficha } } as CommunityIndex;
    expect(registriesForItem(index, '1', []).map((r) => r.id)).toEqual(['Old']);
    expect(registriesForItem(index, '3', []).map((r) => r.id)).toEqual(['Moved']);
    expect(registriesForItem(index, '5', []).map((r) => r.id)).toEqual(['Ficha']);
    expect(registriesForItem(index, '9', ['Old']).map((r) => r.id)).toEqual(['Old']);
    expect(hasWorkshopId(old, '2')).toBe(false);
  });
});
