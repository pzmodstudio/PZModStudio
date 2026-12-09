import { ModListItem } from '../types';

/** Where a starred mod stands: on or off in the active profile, outside it, or not installed. */
export type StarredState = 'on' | 'off' | 'outside' | 'missing';

export interface StarredEntry {
  /** Unique per pin: the installed mod id, else the list item's key. */
  key: string;
  name: string;
  /** The installed mod it is; null when not installed here. */
  modId: string | null;
  workshopId: string | null;
  nexusId: number | null;
  state: StarredState;
}

export interface StarMod {
  mod_id: string;
  name: string;
  workshop_id?: string | null;
  enabled: boolean;
  not_installed?: boolean;
}

/** A real Workshop id: local mods carry none, or the placeholder 9999999999. */
export const realWorkshopId = (id?: string | null): string | null => (id && id !== '0' && id !== '9999999999' ? id : null);

/** What a star on an installed mod puts in Favorites: its Workshop item, else the mod itself. */
export const starItemOf = (mod: { mod_id: string; name: string; workshop_id?: string | null }): ModListItem => {
  const workshop = realWorkshopId(mod.workshop_id);
  return { workshop_id: workshop, mod_id: workshop ? null : mod.mod_id, nexus_id: null, name: mod.name };
};

const plain = (id: string) => id.replace(/^\\/, '');

/**
 * The starred mods as pins: one per installed mod (a Workshop item holding several gives one each),
 * one for a starred mod not installed here. `members`: the active profile's mods, on or off; null
 * with no profile. Sorted by name, those not installed last.
 */
export function starredEntries(items: ModListItem[], mods: StarMod[], members: string[] | null): StarredEntry[] {
  const installed = mods.filter((m) => !m.not_installed);
  const inProfile = members ? new Set(members.map(plain)) : null;
  const out: StarredEntry[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const found = item.workshop_id
      ? installed.filter((m) => realWorkshopId(m.workshop_id) === item.workshop_id)
      : item.mod_id
      ? installed.filter((m) => plain(m.mod_id) === plain(item.mod_id!))
      : [];
    for (const m of found) {
      if (seen.has(m.mod_id)) continue;
      seen.add(m.mod_id);
      const state: StarredState = inProfile && !inProfile.has(plain(m.mod_id)) && !m.enabled ? 'outside' : m.enabled ? 'on' : 'off';
      out.push({ key: `m:${m.mod_id}`, name: m.name, modId: m.mod_id, workshopId: realWorkshopId(m.workshop_id), nexusId: null, state });
    }
    if (found.length === 0) {
      out.push({ key: `i:${item.workshop_id ?? ''}:${item.nexus_id ?? ''}:${item.mod_id ?? ''}`, name: item.name, modId: null, workshopId: item.workshop_id ?? null, nexusId: item.nexus_id ?? null, state: 'missing' });
    }
  }
  const rank = (s: StarredState) => (s === 'missing' ? 1 : 0);
  return out.sort((a, b) => rank(a.state) - rank(b.state) || a.name.localeCompare(b.name));
}

/** The at-hand list: the starred mods of the active profile, and how many others are starred. */
export function atHand(entries: StarredEntry[]): { here: StarredEntry[]; elsewhere: number } {
  const here = entries.filter((e) => e.state === 'on' || e.state === 'off');
  return { here, elsewhere: entries.length - here.length };
}
