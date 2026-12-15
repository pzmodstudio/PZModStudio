import { describe, expect, it } from 'vitest';
import { sourceOf } from './SourceBadge';
import type { CatalogModSummary } from '../../types';

const entry = (over: Partial<CatalogModSummary>): CatalogModSummary => ({
  id: 'Mod',
  name: 'Mod',
  source: { kind: 'local' },
  origin: null,
  workshop_state: null,
  root_dir: 'C:/Zomboid/mods/Mod',
  shadowed_by: null,
  loadability: { status: 'loadable' },
  ...over,
});

describe('source tag of a mod in the Mods folder', () => {
  it('a copy of a Workshop mod says so and opens the Workshop page', () => {
    const src = sourceOf('Mod', entry({ workshop_copy_of: '123' }));
    expect(src.kind).toBe('copy');
    expect(src.url).toContain('id=123');
  });
  it('a mod with no Workshop twin stays a Mods folder mod', () => {
    expect(sourceOf('Mod', entry({})).kind).toBe('local');
  });
  it('a fixed copy stays a fixed copy even with a twin', () => {
    const src = sourceOf('Mod', entry({ workshop_copy_of: '123', origin: { kind: 'compat', workshop_id: '123', source_dir: 'x', changes: [] } }));
    expect(src.kind).toBe('compat');
  });
});
