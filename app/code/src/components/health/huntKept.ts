import type { Check } from '../../services/didItWork';
import type { DoctorCard } from '../doctor/doctorCard';

let hunt: Check | null = null;
let done: number | null = null;
let last: { key: string; card: DoctorCard } | null = null;

export const huntKept = {
  hunt: () => hunt,
  done: () => done,
  card: (key: string): DoctorCard | null => (last && last.key === key ? last.card : null),
  setHunt: (c: Check | null) => {
    hunt = c;
    if (!c) last = null;
  },
  setDone: (at: number | null) => {
    done = at;
  },
  setCard: (key: string, card: DoctorCard | null) => {
    last = card ? { key, card } : null;
  },
};
