import { describe, expect, it } from 'vitest';
import { choicesFor } from './fileChoices';
import type { VfsConflict } from '../../types';

const conflict = (base_content: string): VfsConflict =>
  ({
    id: 'c',
    relative_path: 'media/lua/client/x.lua',
    file_type: 'LUA',
    base_content,
    merged_output: 'merged',
    auto_ast_output: '',
    competing_mods: [
      { mod_id: 'A', mod_name: 'A', content: 'a' },
      { mod_id: 'B', mod_name: 'B', content: 'b' },
    ],
  }) as unknown as VfsConflict;

describe("the Merger's answers for a file", () => {
  it("offers the game's own file only in Dev, and never when the game has none", () => {
    expect(choicesFor(conflict('game'), false).map((c) => c.key)).not.toContain('vanilla');
    expect(choicesFor(conflict('game'), true).map((c) => c.key)).toContain('vanilla');
    expect(choicesFor(conflict('-- vanilla file not present for this path'), true).map((c) => c.key)).not.toContain('vanilla');
  });
  it('always offers each mod', () => {
    expect(choicesFor(conflict('game'), false).map((c) => c.key)).toEqual(expect.arrayContaining(['mod:A', 'mod:B']));
  });
});
