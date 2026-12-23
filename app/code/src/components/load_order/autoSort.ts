import type { ModInfo, SortResult } from '../../types';

export interface SortOutcome {
  sorted: ModInfo[];
  moved: number;
  reasons: NonNullable<SortResult['reasons']>;
}

export const sortOutcome = (mods: ModInfo[], result: SortResult, simple: boolean): SortOutcome | null => {
  const byId = new Map(mods.map((m) => [m.mod_id, m]));
  const sorted = result.order.map((id) => byId.get(id)).filter((m): m is ModInfo => !!m);
  if (sorted.length !== mods.length) return null;
  const on = new Set(mods.filter((m) => m.enabled).map((m) => m.mod_id));
  const onOrder = (ids: string[]) => ids.filter((id) => on.has(id)).join(' ');
  const onMoved = onOrder(mods.map((m) => m.mod_id)) === onOrder(result.order) ? 0 : result.moved.filter((id) => on.has(id)).length;
  return {
    sorted,
    moved: simple ? onMoved : result.moved.length,
    reasons: simple ? (result.reasons ?? []).filter((r) => on.has(r.mod_id) && on.has(r.other)) : result.reasons ?? [],
  };
};
