import React from 'react';
import { AlertTriangle, Clock, Download, PackageOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useDownloads, useItemDownload } from '../../services/downloads';
import { failReason, isPending, originLabel, rowPercent } from '../../utils/downloads';

/**
 * A Workshop item's own download, wherever the item shows (Mod List, Explore, a collection, a
 * profile): waiting, downloading with its bar, installing, or failed. Nothing when Steam has
 * nothing to do for it. A click opens the Downloads page.
 */
export const DownloadBadge: React.FC<{ workshopId: string | null | undefined; className?: string; /** False inside another button (a card): no click of its own. */ interactive?: boolean }> = ({ workshopId, className = '', interactive = true }) => {
  const { t } = useTranslation();
  const row = useItemDownload(workshopId);
  const { openPage } = useDownloads();
  if (!row) return null;
  const pct = rowPercent(row);
  const tone =
    row.state === 'failed'
      ? 'border-red-600/50 bg-red-950/60 text-red-200'
      : row.state === 'waiting'
      ? 'border-slate-600/60 bg-slate-900/80 text-slate-300'
      : 'border-sky-600/50 bg-sky-950/60 text-sky-200';
  const Icon = row.state === 'failed' ? AlertTriangle : row.state === 'waiting' ? Clock : row.state === 'installing' ? PackageOpen : Download;
  const label = t(`downloads.state.${row.state}`) + (row.state === 'downloading' && pct != null ? ` ${pct}%` : '');
  const title = [label, row.state === 'failed' ? failReason(row.why, t) : null, originLabel(row.origin, t), openPage && interactive ? t('downloads.badge.open') : null].filter(Boolean).join(' · ');
  const body = (
    <>
      <span className="flex items-center gap-1">
        <Icon className={`w-3 h-3 shrink-0 ${row.state === 'downloading' ? 'animate-pulse' : ''}`} aria-hidden="true" />
        <span className="truncate">{label}</span>
      </span>
      {(row.state === 'downloading' || row.state === 'installing') && (
        <span className="block mt-0.5 h-0.5 w-full rounded bg-slate-800 overflow-hidden">
          {pct != null ? (
            <span className="block h-full bg-sky-400 transition-[width] duration-700" style={{ width: `${pct}%` }} />
          ) : (
            <span className="block h-full w-1/3 bg-sky-400/70 animate-pulse" />
          )}
        </span>
      )}
    </>
  );
  const cls = `inline-flex flex-col justify-center max-w-[11rem] px-1.5 py-0.5 rounded border text-[10px] font-semibold leading-tight ${tone} ${className}`;
  return openPage && interactive ? (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        openPage();
      }}
      title={title}
      className={`${cls} cursor-pointer hover:brightness-125`}
    >
      {body}
    </button>
  ) : (
    <span title={title} className={cls}>
      {body}
    </span>
  );
};

/**
 * The downloads of a group of Workshop items (a collection's, a profile's): how many Steam still
 * has to fetch, with one bar. Nothing when none.
 */
export const GroupDownloadBadge: React.FC<{ workshopIds: string[]; /** Rows the app queued for this profile name count too. */ profileName?: string; interactive?: boolean; className?: string }> = ({ workshopIds, profileName, interactive = true, className = '' }) => {
  const { t } = useTranslation();
  const { view, openPage } = useDownloads();
  const ids = new Set(workshopIds);
  const rows = (view?.rows ?? []).filter(
    (r) => isPending(r) && (ids.has(r.id) || (!!profileName && (r.origin.kind === 'profile' || r.origin.kind === 'collection_profile') && r.origin.profile === profileName))
  );
  if (rows.length === 0) return null;
  const moving = rows.filter((r) => r.state !== 'waiting');
  const known = moving.map(rowPercent).filter((p): p is number => p != null);
  const pct = known.length > 0 ? Math.round(known.reduce((a, b) => a + b, 0) / known.length) : null;
  const label = moving.length > 0 ? t('downloads.group.downloading', { count: rows.length }) : t('downloads.group.waiting', { count: rows.length });
  const body = (
    <>
      <span className="flex items-center gap-1">
        {moving.length > 0 ? <Download className="w-3 h-3 shrink-0 animate-pulse" aria-hidden="true" /> : <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />}
        <span className="truncate">{label}</span>
      </span>
      {moving.length > 0 && (
        <span className="block mt-0.5 h-0.5 w-full rounded bg-slate-800 overflow-hidden">
          {pct != null ? <span className="block h-full bg-sky-400 transition-[width] duration-700" style={{ width: `${pct}%` }} /> : <span className="block h-full w-1/3 bg-sky-400/70 animate-pulse" />}
        </span>
      )}
    </>
  );
  const cls = `inline-flex flex-col justify-center max-w-[14rem] px-1.5 py-0.5 rounded border text-[10px] font-semibold leading-tight ${moving.length > 0 ? 'border-sky-600/50 bg-sky-950/60 text-sky-200' : 'border-slate-600/60 bg-slate-900/80 text-slate-300'} ${className}`;
  return openPage && interactive ? (
    <button type="button" onClick={(e) => { e.stopPropagation(); openPage(); }} title={t('downloads.badge.open')} className={`${cls} cursor-pointer hover:brightness-125`}>
      {body}
    </button>
  ) : (
    <span className={cls}>{body}</span>
  );
};
