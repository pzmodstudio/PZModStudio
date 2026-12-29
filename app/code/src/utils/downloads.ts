import type { DownloadOrigin, DownloadRow } from '../types';

type T = (key: string, options?: Record<string, unknown>) => string;

export const downloadTime = (row: DownloadRow): string => {
  if (row.finished_at) return row.finished_at;
  if (row.queued_at == null) return row.started_at ?? '';
  const d = new Date(row.queued_at * 1000);
  const two = (v: number) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
};

/** Where a download came from, in words: "Collection X, new profile Y", "Explore", "Steam (outside the app)". */
export const originLabel = (origin: DownloadOrigin, t: T): string => {
  switch (origin.kind) {
    case 'collection_profile':
      return origin.collection === origin.profile
        ? t('downloads.origin.collectionProfileSame', { collection: origin.collection })
        : t('downloads.origin.collectionProfile', { collection: origin.collection, profile: origin.profile });
    case 'profile':
      return t('downloads.origin.profile', { profile: origin.profile });
    case 'collection':
      return t('downloads.origin.collection', { collection: origin.collection });
    case 'list':
      return t('downloads.origin.list', { list: origin.list });
    case 'explore':
      return t('downloads.origin.explore');
    default:
      return t('downloads.origin.steam');
  }
};

/** The same origin twice (for grouping on the bar). */
export const sameOrigin = (a: DownloadOrigin, b: DownloadOrigin): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Waiting or on its way: still Steam's to do. */
export const isPending = (row: DownloadRow): boolean => row.state === 'waiting' || row.state === 'downloading' || row.state === 'installing';

/** How far the row is, 0-100, when Steam says; null when it does not (waiting, or no sizes yet). */
export const rowPercent = (row: DownloadRow): number | null => {
  if (row.state === 'installing' || row.state === 'installed') return 100;
  if (row.state !== 'downloading' || !row.total_bytes || row.done_bytes == null) return null;
  return Math.max(0, Math.min(100, Math.round((row.done_bytes / row.total_bytes) * 100)));
};

/** Why a row failed, in plain words. */
export const failReason = (why: string | null, t: T): string => {
  if (!why) return t('downloads.why.unknown');
  if (/access denied/i.test(why)) return t('downloads.why.denied');
  if (/does not exist|file not found|\(9\)/i.test(why)) return t('downloads.why.gone');
  if (/disk|space/i.test(why)) return t('downloads.why.disk', { why });
  return t('downloads.why.steam', { why });
};

/** The rows "Remove all" takes out: everything Steam still has to do that is not an update of a mod on disk. */
export const removableIds = (rows: DownloadRow[]): string[] => rows.filter((r) => r.can_remove && isPending(r)).map((r) => r.id);

/** Rows that can go up: waiting ones behind another waiting one. */
export const canMoveUp = (rows: DownloadRow[], row: DownloadRow): boolean => {
  if (row.state !== 'waiting') return false;
  const waiting = rows.filter((r) => r.state === 'waiting');
  return waiting.length > 1 && waiting[0].id !== row.id;
};

/** Counts for the page's header and the sidebar. */
export const downloadCounts = (rows: DownloadRow[]) => ({
  active: rows.filter((r) => r.state === 'downloading' || r.state === 'installing').length,
  waiting: rows.filter((r) => r.state === 'waiting').length,
  failed: rows.filter((r) => r.state === 'failed').length,
  installed: rows.filter((r) => r.state === 'installed').length,
});

/**
 * Where the items on the bar came from: one label when they share an origin, else the first's
 * with how many other sources there are.
 */
export const barOrigin = (rows: DownloadRow[], t: T): string | null => {
  const pending = rows.filter(isPending);
  if (pending.length === 0) return null;
  const first = pending[0].origin;
  const others = new Set(pending.filter((r) => !sameOrigin(r.origin, first)).map((r) => JSON.stringify(r.origin))).size;
  const label = originLabel(first, t);
  return others > 0 ? t('downloads.origin.andOthers', { origin: label, count: others }) : label;
};
