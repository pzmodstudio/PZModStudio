import type { AppProfile, BrainSessionBrief, ModInfo } from '../../types';
import { realWorkshopId } from '../../utils/starred';

export type RefugeMode = 'full' | 'lite' | 'bare';
export const refugeKey = 'pz_hub_refuge';
export const refugeNoteKey = (folder: string, profileId: string) => 'pz_hub_chalk_' + JSON.stringify([folder, profileId]);

export function readRefuge(key: string) {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

export function saveRefuge(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function profileChoice(active: Pick<AppProfile, 'id' | 'name'>, profiles: Pick<AppProfile, 'id' | 'name'>[], id: string) {
  const list = [active, ...profiles.filter(item => item.id !== active.id)];
  const current = Math.max(0, list.findIndex(item => item.id === id));
  const at = (n: number) => list[(current + n + list.length) % list.length];
  return { shown: at(0), previous: at(-1).id, next: at(1).id, canStep: list.length > 1 };
}

export function workshopItems(mods: Pick<ModInfo, 'not_installed' | 'workshop_id'>[]) {
  return new Set(mods.filter(m => !m.not_installed && m.workshop_id && realWorkshopId(m.workshop_id) && /^[1-9]\d*$/.test(m.workshop_id)).map(m => m.workshop_id)).size;
}

export function recentDays(sessions: Pick<BrainSessionBrief, 'kind' | 'started'>[], now: Date, lang: string) {
  const short = new Intl.DateTimeFormat(lang, { weekday: 'narrow' });
  const date = new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric' });
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + i);
    const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
    const count = sessions.filter(s => s.kind === 'client' && s.started >= day.getTime() / 1000 && s.started < next.getTime() / 1000 && s.started <= now.getTime() / 1000).length;
    return { short: short.format(day), date: date.format(day), count };
  });
}
