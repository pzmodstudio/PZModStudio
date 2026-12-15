import React from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, RefreshCw } from 'lucide-react';
import { Stamp } from '../../../theme/ui';
import { Collection, SegmentKey, bytesText } from '../hubData';
import { DiskTotals } from '../diskTotals';
import { Go, GoTo } from './common';
import { lastCopies } from '../../../services/studioCopies';
import { copiesTotal } from '../../../utils/copies';

const COLORS: Record<SegmentKey, string> = { inUse: '#9ccc5a', idle: '#d9a066', unused: '#4b5160', versions: '#6f9fc7' };

interface Props {
  data: Collection;
  /** Where the room goes, once measured: mods by where they live, and the Studio's own places. */
  totals: DiskTotals | null;
  measuredAt: number | null;
  busy: boolean;
  failed: boolean;
  onMeasure: () => void;
  go: GoTo | null;
}

/** Mods on disk, on in the profile, what they take measured (never guessed) and what could go. */
export const CollectionWidget: React.FC<Props> = ({ data, totals, measuredAt, busy, failed, onMeasure, go }) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const total = data.segments.reduce((n, s) => n + s.bytes, 0);
  const disk = go ? () => go('HEALTH', 'disk') : undefined;
  const list = go ? () => go('MOD_LIST') : undefined;
  const stat = (n: React.ReactNode, label: string, to?: () => void) => (
    <Go to={to} className="flex flex-col gap-1">
      <span className="pz-number hub-big">{n}</span>
      <span className="pz-quiet text-xs text-slate-400">{label}</span>
    </Go>
  );
  return (
    <div className="hub-split">
      <div className="flex flex-col gap-3 min-w-0">
      <div className="flex flex-wrap items-end gap-x-7 gap-y-3">
        {stat(data.onDisk, t('hub.collection.onDisk'), list)}
        {data.active !== null && stat(data.active, t('hub.collection.active'), list)}
        {data.modsBytes !== null ? (
          stat(bytesText(data.modsBytes, lang), t('hub.collection.bytes'), disk)
        ) : (
          <span className="pz-quiet text-xs text-slate-400 flex items-center gap-1.5">
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            {busy ? t('hub.collection.measuring') : failed ? t('hub.collection.failed') : t('hub.collection.notMeasured')}
          </span>
        )}
        {data.freeable && data.freeable.bytes > 0 && (
          <Go to={disk} title={t('hub.collection.freeTip', { count: data.freeable.count })}>
            <Stamp>{t('hub.collection.free', { size: bytesText(data.freeable.bytes, lang) })}</Stamp>
          </Go>
        )}
      </div>
      {total > 0 && (
        <>
          <div className="flex h-2 rounded-full overflow-hidden bg-slate-800" aria-hidden="true">
            {data.segments.map((s) => (
              <span key={s.key} style={{ width: `${(s.bytes / total) * 100}%`, background: COLORS[s.key] }} />
            ))}
          </div>
          <div className="pz-body flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-300">
            {data.segments.map((s) => (
              <span key={s.key} className="flex items-center gap-1.5" title={t(`hub.collection.seg.${s.key}Tip`)}>
                <i className="inline-block w-2 h-2 rounded-sm" style={{ background: COLORS[s.key] }} />
                {t(`hub.collection.seg.${s.key}`)} {bytesText(s.bytes, lang)}
              </span>
            ))}
          </div>
        </>
      )}
      </div>
      <div className="flex flex-col gap-3 min-w-0">
      {totals && (
        <div className="pz-body flex flex-col gap-0.5 text-[11px] text-slate-300">
          <div>
            {t('hub.collection.where.mods', { workshop: bytesText(totals.workshopBytes, lang) || '0 B', local: bytesText(totals.localBytes, lang) || '0 B' })}
            {totals.uploadBytes > 0 && ' · ' + t('hub.collection.where.uploads', { size: bytesText(totals.uploadBytes, lang) })}
          </div>
          {totals.places.map((p) => (
            <div key={p.key} className="flex flex-wrap gap-x-2 text-slate-400" title={p.path}>
              <span className="text-slate-300">{t(`disk.folder.${p.key}`)}</span>
              <span>{bytesText(p.bytes, lang)}</span>
              <span className="text-slate-500">{p.free !== null ? t('hub.collection.where.free', { disk: p.disk, free: bytesText(p.free, lang) }) : t('hub.collection.where.freeUnknown', { disk: p.disk })}</span>
            </div>
          ))}
        </div>
      )}
      {disk && (
        <Go to={disk} className="self-start text-[11px] text-slate-300" title={t('hub.collection.copiesTip')}>
          {lastCopies
            ? t('hub.collection.copies', { size: bytesText(copiesTotal(lastCopies.places.filter((p) => p.kind !== 'studio_bin')), lang) || '0 B', count: lastCopies.places.filter((p) => p.kind !== 'studio_bin').length })
            : t('hub.collection.copiesLink')}
        </Go>
      )}
      <div className="pz-quiet flex items-center gap-2 text-[10.5px] text-slate-500">
        {measuredAt && <span>{t('hub.collection.measuredAt', { time: new Date(measuredAt).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' }) })}</span>}
        {!busy && (
          <button type="button" onClick={onMeasure} className="flex items-center gap-1 underline hover:text-slate-200 cursor-pointer">
            <RefreshCw className="w-3 h-3" aria-hidden="true" /> {measuredAt ? t('hub.collection.again') : t('hub.collection.measure')}
          </button>
        )}
      </div>
      </div>
    </div>
  );
};
