import { describe, expect, it } from 'vitest';
import { BackStatus, backState } from './studioBack';

const status = (over: Partial<BackStatus>): BackStatus => ({ kind: 'folder', phase: 'done', from_home: 'C:/A', to: 'D:/B', left: [], left_behind: [], ...over });

describe('backState', () => {
  it('is nothing without a journal', () => {
    expect(backState(null)).toBeNull();
  });

  it('asks to undo a move cut short, whatever its kind', () => {
    expect(backState(status({ phase: 'copying' }))).toBe('copying');
    expect(backState(status({ kind: 'standard', phase: 'copying' }))).toBe('copying');
  });

  it('tells a finished move to another folder from one back to Standard', () => {
    expect(backState(status({}))).toBe('done_folder');
    expect(backState(status({ kind: 'standard' }))).toBe('done_standard');
    expect(backState(status({ phase: 'switched' }))).toBe('switched');
  });
});
