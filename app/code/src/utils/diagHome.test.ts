import { describe, expect, it } from 'vitest';
import { homeBlocks, homeMode } from './diagHome';

describe('the front page of Diagnostics, per mode', () => {
  it('picks the mode: Simple wins, Dev only inside Complete', () => {
    expect(homeMode(true, true)).toBe('simple');
    expect(homeMode(false, true)).toBe('dev');
    expect(homeMode(false, false)).toBe('complete');
  });

  it('Simple shows what to do, Your call as a count, diagnostic tools, never the reports row', () => {
    expect(homeBlocks('simple')).toEqual(['groups', 'callCount', 'didItWork', 'cycles', 'doctor']);
  });

  it('Complete and Dev keep the findings first and diagnostic tools last', () => {
    for (const mode of ['complete', 'dev'] as const) {
      const blocks = homeBlocks(mode);
      expect(blocks[0]).toBe('groups');
      expect(blocks[blocks.length - 1]).toBe('doctor');
      expect(blocks).not.toContain('learned');
    }
  });

  it('the Mods state card is gone: the verdict says it; Game and Server are quiet lines', () => {
    for (const mode of ['complete', 'dev'] as const) expect(homeBlocks(mode)).toEqual(['groups', 'didItWork', 'cycles', 'running', 'doctor']);
    expect(homeBlocks('simple')).not.toContain('running');
  });
});
