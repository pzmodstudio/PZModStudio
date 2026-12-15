import { describe, expect, it } from 'vitest';
import { addCall, addEvent, emptyRecording, findCall, MAX_CALLS_PER_COMMAND, parseRecording, REDACTED, redact, safeEmpty, stableKey, validName } from './recording';

describe('redact', () => {
  it('hides secret fields at any depth and keeps the rest', () => {
    const out = redact({ name: 'a', apiKey: 'k', nested: { password: 'p', token: 't', list: [{ webhook_url: 'w', keep: 1 }] } });
    expect(out).toEqual({ name: 'a', apiKey: REDACTED, nested: { password: REDACTED, token: REDACTED, list: [{ webhook_url: REDACTED, keep: 1 }] } });
  });

  it('keeps fields that only look like secrets, hides a bare secret a secret command returns', () => {
    expect(redact({ author: 'x', passed: true })).toEqual({ author: 'x', passed: true });
    const rec = emptyRecording('t');
    addCall(rec, 'get_webhook_url', {}, { result: 'https://example' });
    expect(rec.calls.get_webhook_url[0].result).toBe(REDACTED);
  });

  it('drops bytes and functions, keeps empty secrets empty', () => {
    expect(redact({ data: new Uint8Array([1, 2]), fn: () => 1, secret: '' })).toEqual({ data: null, secret: '' });
    expect(redact(undefined)).toBeNull();
  });
});

describe('stableKey', () => {
  it('ignores key order and undefined fields', () => {
    expect(stableKey({ b: 1, a: [1, { d: 2, c: 3 }], u: undefined })).toBe(stableKey({ a: [1, { c: 3, d: 2 }], b: 1 }));
  });
});

describe('recording', () => {
  it('keeps one entry per argument set, the newest last', () => {
    const rec = emptyRecording('t');
    addCall(rec, 'cmd', { a: 1 }, { result: 1 });
    addCall(rec, 'cmd', { a: 2 }, { result: 2 });
    addCall(rec, 'cmd', { a: 1 }, { result: 3 });
    expect(rec.calls.cmd.map((c) => c.result)).toEqual([2, 3]);
  });

  it('caps the entries per command', () => {
    const rec = emptyRecording('t');
    for (let i = 0; i < MAX_CALLS_PER_COMMAND + 5; i++) addCall(rec, 'cmd', { i }, { result: i });
    expect(rec.calls.cmd).toHaveLength(MAX_CALLS_PER_COMMAND);
    expect(rec.calls.cmd[0].result).toBe(5);
  });

  it('keeps errors and redacts secrets in arguments', () => {
    const rec = emptyRecording('t');
    addCall(rec, 'login', { user: 'u', password: 'p' }, { error: 'nope' });
    expect(rec.calls.login[0]).toEqual({ args: { user: 'u', password: REDACTED }, error: 'nope' });
  });

  it('finds the exact call, else the last one of the command', () => {
    const rec = emptyRecording('t');
    addCall(rec, 'cmd', { a: 1 }, { result: 'one' });
    addCall(rec, 'cmd', { a: 2 }, { result: 'two' });
    expect(findCall(rec, 'cmd', { a: 1 })).toEqual({ found: true, call: { args: { a: 1 }, result: 'one' } });
    expect(findCall(rec, 'cmd', { a: 9 })).toEqual({ found: true, call: { args: { a: 2 }, result: 'two' } });
    expect(findCall(rec, 'other', {})).toEqual({ found: false });
  });

  it('matches a call whose secret argument was redacted', () => {
    const rec = emptyRecording('t');
    addCall(rec, 'save_key', { key_name: 'x', apiKey: 'real' }, { result: true });
    const hit = findCall(rec, 'save_key', { key_name: 'x', apiKey: 'other' });
    expect(hit.found && hit.call.result).toBe(true);
  });

  it('caps events per name', () => {
    const rec = emptyRecording('t');
    for (let i = 0; i < 40; i++) addEvent(rec, 'e', { i, token: 's' });
    expect(rec.events.e).toHaveLength(30);
    expect(rec.events.e[29]).toEqual({ i: 39, token: REDACTED });
  });
});

describe('safeEmpty and parsing', () => {
  it('answers from defaults, else null, with a fresh copy', () => {
    const defaults = { list_cmd: [] as unknown[] };
    const a = safeEmpty('list_cmd', defaults) as unknown[];
    a.push(1);
    expect(safeEmpty('list_cmd', defaults)).toEqual([]);
    expect(safeEmpty('unknown', defaults)).toBeNull();
  });

  it('parses junk into an empty recording', () => {
    expect(parseRecording(null, 'x').calls).toEqual({});
    expect(parseRecording({ calls: { a: [] }, events: 5 }, 'x')).toMatchObject({ name: 'x', calls: { a: [] }, events: {} });
  });

  it('accepts only plain file names', () => {
    expect(validName('demo-1.v2')).toBe(true);
    expect(validName('../x')).toBe(false);
    expect(validName('con')).toBe(false);
    expect(validName('nul.json')).toBe(false);
    expect(validName('demo.')).toBe(false);
    expect(validName('.hidden')).toBe(false);
    expect(validName('')).toBe(false);
  });
});
