import { describe, expect, it } from 'vitest';
import { EVENTS_KEY, addEvent, dayKey, eventsOn, parseEvents, playedDays, readEvents, removeEvent, saveEvents, updateEvent, upcoming } from './calendarEvents';

const memory = (): Storage => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 } as Storage;
};

describe('calendar events', () => {
  it('adds, sorts by day and time, edits and deletes', () => {
    let list = addEvent([], { date: '2026-12-20', title: 'Server restart', kind: 'server', time: '21:00' }, 'a');
    list = addEvent(list, { date: '2026-12-20', title: 'Update mods', kind: 'modding', time: '09:30' }, 'b');
    list = addEvent(list, { date: '2026-12-12', title: 'Game night', kind: 'play' }, 'c');
    expect(list.map((e) => e.id)).toEqual(['c', 'b', 'a']);
    list = updateEvent(list, 'a', { date: '2026-12-11', title: 'Restart moved', kind: 'server' });
    expect(list[0]).toEqual({ id: 'a', date: '2026-12-11', title: 'Restart moved', kind: 'server' });
    list = removeEvent(list, 'c');
    expect(list.map((e) => e.id)).toEqual(['a', 'b']);
  });

  it('refuses an empty title or a broken date, and cleans the rest', () => {
    expect(addEvent([], { date: '2026-12-20', title: '  ', kind: 'play' }, 'x')).toEqual([]);
    expect(addEvent([], { date: '20-12-2026', title: 'x', kind: 'play' }, 'x')).toEqual([]);
    const [e] = addEvent([], { date: '2026-12-20', title: ' Wipe ', kind: 'nope' as never, time: '25:00', note: '  ' }, 'x');
    expect(e).toEqual({ id: 'x', date: '2026-12-20', title: 'Wipe', kind: 'other' });
  });

  it('finds a day, and what is coming from today on', () => {
    const list = parseEvents(JSON.stringify([
      { id: '1', date: '2026-12-01', title: 'Past', kind: 'play' },
      { id: '2', date: '2026-12-10', title: 'Today', kind: 'modding' },
      { id: '3', date: '2027-01-02', title: 'Later', kind: 'server' },
      { id: '4', date: '2027-02-02', title: 'Much later', kind: 'other' },
    ]));
    expect(eventsOn(list, '2026-12-10').map((e) => e.id)).toEqual(['2']);
    expect(upcoming(list, '2026-12-10', 2).map((e) => e.id)).toEqual(['2', '3']);
  });

  it('survives broken storage and round-trips', () => {
    expect(parseEvents('{nope')).toEqual([]);
    expect(parseEvents('{"a":1}')).toEqual([]);
    const s = memory();
    saveEvents(addEvent([], { date: '2026-12-24', title: 'Eve', kind: 'play' }, 'e'), s);
    expect(s.getItem(EVENTS_KEY)).toContain('Eve');
    expect(readEvents(s)).toEqual([{ id: 'e', date: '2026-12-24', title: 'Eve', kind: 'play' }]);
  });

  it('marks the days a session started', () => {
    const at = new Date(2026, 11, 9, 22, 30).getTime() / 1000;
    expect(playedDays([at, at + 60]).has(dayKey(2026, 11, 9))).toBe(true);
    expect(playedDays([at]).size).toBe(1);
  });
});
