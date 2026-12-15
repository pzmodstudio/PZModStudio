type T = (key: string, options?: Record<string, unknown>) => string;

/** A place where the Studio stored a copy (`studio_copies_cmd`). */
export interface CopyPlace {
  key: string;
  kind: CopyKind | 'studio_bin';
  label: string;
  path: string;
  bytes: number;
  shared_bytes: number;
  files: number;
  disk: string;
  free_bytes: number | null;
  in_use: string | null;
  in_use_detail: string | null;
  saves: number;
  keeps_again: boolean;
  recycle_refused: string | null;
  original: string | null;
  at: number | null;
}

export type CopyKind = 'frozen' | 'versions' | 'compat' | 'prerelease' | 'second' | 'save_backups' | 'list_backups' | 'game_archive' | 'appearance';

export const COPY_KINDS: CopyKind[] = ['frozen', 'versions', 'compat', 'prerelease', 'second', 'save_backups', 'list_backups', 'game_archive', 'appearance'];

/** The room it really takes: a frozen build's files shared with Steam take none of their own. */
export const ownBytes = (p: CopyPlace): number => Math.max(0, p.bytes - p.shared_bytes);

export const copiesTotal = (list: CopyPlace[]): number => list.reduce((n, p) => n + ownBytes(p), 0);

/** What an explanation block says of its kind, measured: one place's folder, or how many there are. */
export interface ExplainerFacts {
  count: number;
  bytes: number;
  shared: number;
  /** The folder to open: only when there is one place. */
  path: string | null;
  disk: string | null;
  free: number | null;
}

export const explainerFacts = (list: CopyPlace[], kind: CopyKind): ExplainerFacts => {
  const mine = list.filter((p) => p.kind === kind);
  const first = mine[0];
  return {
    count: mine.length,
    bytes: mine.reduce((n, p) => n + ownBytes(p), 0),
    shared: mine.reduce((n, p) => n + p.shared_bytes, 0),
    path: mine.length === 1 ? first.path : null,
    disk: first?.disk ?? null,
    free: first?.free_bytes ?? null,
  };
};

/** The one line said before it goes: what the player loses. */
export const consequence = (p: CopyPlace, t: T): string => {
  switch (p.kind) {
    case 'frozen':
      return t('copies.lose.frozen', { version: p.label });
    case 'versions':
      return t('copies.lose.versions') + (p.keeps_again ? ' ' + t('copies.lose.keepsAgain') : '');
    case 'compat':
      return t('copies.lose.compat', { name: p.label });
    case 'prerelease':
    case 'second':
      return t(`copies.lose.${p.kind}`, { count: p.saves });
    default:
      return t(`copies.lose.${p.kind}`);
  }
};

/** How it can go now: refused with the reason, the Recycle Bin, or only the Studio's bin. */
export type RemoveWay = { way: 'refused'; reason: string } | { way: 'recycle' } | { way: 'studio_bin'; why: string } | { way: 'in_bin' };

export const removeWay = (p: CopyPlace, t: T): RemoveWay => {
  if (p.kind === 'studio_bin') return { way: 'in_bin' };
  if (p.in_use) return { way: 'refused', reason: t(`copies.inUse.${p.in_use}`, { who: p.in_use_detail ?? '' }) };
  if (p.recycle_refused) return { way: 'studio_bin', why: t(`copies.binRefused.${p.recycle_refused}`) };
  return { way: 'recycle' };
};

/** Biggest first, the Studio's bin last. */
export const sortPlaces = (list: CopyPlace[]): CopyPlace[] =>
  [...list].sort((a, b) => Number(a.kind === 'studio_bin') - Number(b.kind === 'studio_bin') || ownBytes(b) - ownBytes(a));
