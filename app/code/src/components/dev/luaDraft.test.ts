import { expect, it } from 'vitest';
import { acceptDraft, blocks, eligible, limit, permitted } from './luaDraft';

it('offers complete Lua blocks one by one and excludes nested examples', () => {
  const reply = ['````md', '```lua', 'print(0)', '```', '````', '```Lua', 'print(1)', '```', '~~~ lua', 'print(2)', '~~~', '```lua', 'oops'];
  expect(blocks(reply.join('\r\n'))).toEqual(['print(1)', 'print(2)']);
  expect(blocks('```lua\n   \n```')).toEqual([]);
});

it('keeps metadata and requires explicit consent for B41 or any existing code', () => {
  const form = { id: 'First', author: 'A', lua: 'old', also41: false };
  expect(acceptDraft(form, 'next', false)).toBe(form);
  const previous = { ...form, lua: '', also41: true };
  expect(acceptDraft(previous, 'next', false)).toBe(previous);
  expect(acceptDraft(previous, 'next', true)).toEqual({ ...form, lua: 'next' });
  expect(acceptDraft({ ...form, lua: '' }, 'next', false)).toEqual({ ...form, lua: 'next' });
});

it('never truncates oversized text or allows nulls', () => {
  expect(eligible('界'.repeat(limit))).toBe(true);
  for (const lua of [' ', 'a\0b', '界'.repeat(limit+1)]) {
    const form = { also41: false, lua: 'keep' };
    expect(acceptDraft(form, lua, true)).toBe(form);
  }
});

it('requires a fresh syntax check for the exact draft and leaves template creation alone', () => {
  const check = { code: 'print(1)', valid: true };
  expect(permitted('', undefined)).toBe(true);
  expect(permitted('print(1)', undefined)).toBe(false);
  expect(permitted('print(2)', check)).toBe(false);
  expect(permitted('print(1)', { ...check, valid: false })).toBe(false);
  expect(permitted('print(1)', check)).toBe(true);
});
