import type { Scope } from '../components/doctor/doctorActions';
import type { Answer, FeedbackTarget } from './doctorMemory';
import type { Check } from './didItWork';

export type Progress = 'suggested' | 'applied' | 'awaiting' | 'resolved' | 'persistent' | 'inconclusive' | 'undone';
export type Receipt = { folder: string; label: string; at: number; undone: boolean };
const storageKey = (scope: Scope) => 'doctor.follow.1.' + JSON.stringify([scope.dir, scope.id]);
const listeners = new Set<() => void>();
const recent = new Map<string, Receipt[]>();
const empty: Receipt[] = [];

export function followChanges(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function receipts(scope?: Scope): Receipt[] {
  if (!scope?.id || !scope.dir) return empty;
  const key = storageKey(scope);
  const current = recent.get(key);
  if (current) return current;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(saved)) {
      const list = saved.filter(r => r && typeof r.folder === 'string' && typeof r.label === 'string' && Number.isFinite(r.at) && typeof r.undone === 'boolean').slice(0, 40);
      recent.set(key, list);
      return list;
    }
  } catch {}
  return empty;
}

export function recordDoctorAction(scope: Scope, command: string, payload: Record<string, unknown>, label: string, folder: string) {
  if (!scope.id || !scope.dir || !folder) return;
  const before = receipts(scope);
  let next: Receipt[];
  if (command === 'undo_doctor_change_cmd') {
    if (!before.some(r => r.folder === payload.folder)) return;
    next = before.map(r => r.folder === payload.folder ? { ...r, undone: true } : r);
  } else if (command === 'apply_doctor_plan_cmd' || command === 'doctor_toggle_cmd') {
    if (before.some(r => r.folder === folder)) return;
    next = [{ folder, label, at: Math.floor(Date.now() / 1000), undone: false }, ...before].slice(0, 40);
  } else return;
  const key = storageKey(scope);
  recent.set(key, next);
  try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
  listeners.forEach(fn => fn());
}

export function progress(answer: Answer | '', applied: boolean, waiting: boolean, undone = false): Progress {
  if (undone) return 'undone';
  if (!applied) return 'suggested';
  if (answer === 'yes') return 'resolved';
  if (answer === 'no') return 'persistent';
  if (answer === 'unsure') return 'inconclusive';
  return waiting ? 'awaiting' : 'applied';
}

export const ticket = (r: Receipt) => r.folder.split(/[\\/]/).pop() ?? '';

export function receiptTarget(profile: string, r: Receipt): FeedbackTarget {
  return { kind: 'step', code: 'profile_change', key: JSON.stringify([profile, ticket(r)]), mod_id: '', title: r.label,
    extra: { profile, receipt: ticket(r), fix_at: String(r.at) } };
}

export function scopedChecks(list: Check[], profile?: string, changes: Receipt[] = []) {
  return list.filter(c => {
    if (c.target.kind !== 'step') return true;
    const extra = c.target.extra;
    if (extra?.profile !== profile) return false;
    return !extra?.receipt || !changes.some(r => ticket(r) === extra.receipt && r.undone);
  });
}

export function openStep(list: Check[]) {
  return list.filter(c => c.target.kind === 'step' && c.target.code !== 'profile_change' && c.ask && !c.answer).sort((a, b) => b.at - a.at)[0];
}

export function saveSuggestion(scope: Scope | undefined, tried: string[] | null) {
  if (!scope?.id || !scope.dir) return;
  const key = storageKey(scope) + '.guide';
  try {
    if (tried) localStorage.setItem(key, JSON.stringify(tried));
    else localStorage.removeItem(key);
  } catch {}
}

export function readSuggestion(scope?: Scope): string[] | null {
  if (!scope?.id || !scope.dir) return null;
  try {
    const value = JSON.parse(localStorage.getItem(storageKey(scope) + '.guide') ?? 'null');
    if (Array.isArray(value) && value.every(id => typeof id === 'string')) return value;
  } catch {}
  return null;
}
