import { describe, expect, it } from 'vitest';
import type { Check } from '../../services/didItWork';
import type { DoctorCard } from '../doctor/doctorCard';
import { huntKept } from './huntKept';

const hunt = { id: 'a', answered_at: 20 } as Check;
const done: DoctorCard = { text: 'Found it: Night', source: 'bisect' };

describe('the hunt Next step shows outlives leaving Diagnostics', () => {
  it('keeps the hunt, when it ended and its last card for the next visit', () => {
    huntKept.setHunt(hunt);
    huntKept.setDone(30);
    huntKept.setCard('hunt:a', done);
    expect(huntKept.hunt()).toBe(hunt);
    expect(huntKept.done()).toBe(30);
    expect(huntKept.card('hunt:a')).toBe(done);
    expect(huntKept.card('hunt:b')).toBeNull();
  });

  it('forgets the card once Next step no longer shows the hunt', () => {
    huntKept.setHunt(hunt);
    huntKept.setCard('hunt:a', done);
    huntKept.setHunt(null);
    huntKept.setHunt(hunt);
    expect(huntKept.card('hunt:a')).toBeNull();
  });
});
