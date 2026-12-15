import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Archive, FolderOpen, Loader2, RefreshCw, Trash2, Undo2 } from 'lucide-react';
import type { StudioPathsUI } from '../../types';
import { CopiesApi, useCopyPlaces } from '../../services/studioCopies';
import { CopyPlace, consequence, copiesTotal, ownBytes, removeWay, sortPlaces } from '../../utils/copies';
import { sizeText } from '../../utils/downloads';
import { Heading, Stamp } from '../../theme/ui';
import { ask } from '../common/ask';

const btn = 'pz-btn pz-pill-s flex items-center gap-1 px-2 py-1 rounded-md border border-slate-700 text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer disabled:opacity-50';

/**
 * "The Studio's copies": every place the Studio stored one, what it takes, where, whether
 * something uses it now; Open folder, and Delete to the Recycle Bin (or the Studio's bin when the
 * Recycle Bin cannot take it), never deleted for good.
 */
export const StudioCopiesPanel: React.FC<{ paths: StudioPathsUI }> = ({ paths }) => {
  const { t } = useTranslation();
  const { places, error, loading, reload } = useCopyPlaces(paths, null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const list = places ? sortPlaces(places) : [];
  const studio = list.filter((p) => p.kind !== 'studio_bin');

  const act = async (key: string, work: () => Promise<string | null>) => {
    setBusy(key);
    setNotice(null);
    try {
      const text = await work();
      if (text) setNotice({ ok: true, text });
    } catch (e) {
      setNotice({ ok: false, text: String(e).replace(/^[a-z_:]+: /, '') });
    } finally {
      setBusy(null);
      void reload();
    }
  };

  const name = (p: CopyPlace) => [t(`copies.kind.${p.kind === 'studio_bin' ? p.in_use_detail : p.kind}`), p.label].filter(Boolean).join(': ');

  const remove = (p: CopyPlace, to: 'recycle' | 'studio_bin') =>
    act(p.key, async () => {
      const where = to === 'recycle' ? t('copies.confirmRecycle') : t('copies.confirmStudioBin');
      if (!(await ask({ body: `${name(p)} (${sizeText(ownBytes(p)) || '0 KB'})\n\n${consequence(p, t)}\n\n${where}`, danger: to === 'recycle' }))) return null;
      await CopiesApi.remove(paths, p.key, to);
      return to === 'recycle' ? t('copies.removed', { name: name(p) }) : t('copies.movedToBin', { name: name(p) });
    });

  return (
    <section className="space-y-2" id="studio-copies">
      <Heading right={
        <button type="button" disabled={loading} onClick={() => void reload()} className={btn}>
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />} {t('copies.measure')}
        </button>
      }>
        {t('copies.title')}
      </Heading>
      <p className="pz-quiet text-[11px] text-slate-400 leading-relaxed">{t('copies.intro')}</p>
      {places && <p className="pz-body text-[11px] text-slate-300">{t('copies.total', { size: sizeText(copiesTotal(studio)) || '0 KB', count: studio.length })}</p>}
      {error && <p className="text-[11px] text-red-300">{error}</p>}
      {notice && <p className={`text-[11px] ${notice.ok ? 'text-emerald-300' : 'text-red-300'}`}>{notice.text}</p>}
      {places && list.length === 0 && <p className="pz-quiet text-[11px] text-slate-500">{t('copies.empty')}</p>}
      <ul className="space-y-1.5">
        {list.map((p) => {
          const way = removeWay(p, t);
          const working = busy === p.key;
          return (
            <li key={p.key} className="pz-list-row pz-card-flat pz-card-flat-s border border-slate-800 bg-slate-900/60 px-3 py-2 flex flex-wrap items-start gap-x-3 gap-y-1">
              <Archive className="w-4 h-4 text-sky-300 mt-0.5 shrink-0" aria-hidden="true" />
              <div className="flex-1 min-w-[220px] space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-100">{name(p)}</span>
                  <span className="text-[11px] font-mono text-slate-300">{sizeText(ownBytes(p)) || '0 KB'}</span>
                  {p.in_use && <Stamp tone="warn">{t('copies.inUseStamp')}</Stamp>}
                </div>
                <div className="pz-quiet text-[11px] text-slate-400">{p.kind === 'studio_bin' ? t('copies.binFrom', { path: p.original ?? '' }) : t(`copies.what.${p.kind}`)}</div>
                {p.shared_bytes > 0 && <div className="pz-quiet text-[11px] text-slate-500">{t('copies.block.shared', { size: sizeText(p.shared_bytes) })}</div>}
                <div className="text-[10.5px] font-mono text-slate-500 truncate" title={p.path}>{p.path}</div>
                <div className="pz-quiet text-[10.5px] text-slate-500">{p.free_bytes != null ? t('copies.drive', { disk: p.disk, free: sizeText(p.free_bytes) }) : p.disk}</div>
                {way.way === 'refused' && <div className="text-[11px] text-amber-200">{way.reason}</div>}
                {way.way === 'studio_bin' && <div className="text-[11px] text-amber-200">{way.why}</div>}
                {way.way === 'in_bin' && <div className="pz-quiet text-[11px] text-slate-400">{t('copies.binNote')}</div>}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {working && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" aria-hidden="true" />}
                <button type="button" disabled={busy !== null} className={btn} onClick={() => void act(p.key, async () => (await CopiesApi.open(paths, p.key), null))}>
                  <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" /> {t('copies.open')}
                </button>
                {way.way === 'recycle' && (
                  <button type="button" disabled={busy !== null} className={`${btn} hover:border-red-700/60`} onClick={() => void remove(p, 'recycle')}>
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> {t('copies.delete')}
                  </button>
                )}
                {way.way === 'studio_bin' && (
                  <button type="button" disabled={busy !== null} className={btn} onClick={() => void remove(p, 'studio_bin')}>
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> {t('copies.toStudioBin')}
                  </button>
                )}
                {way.way === 'in_bin' && (
                  <button type="button" disabled={busy !== null} className={btn} onClick={() => void act(p.key, async () => (await CopiesApi.putBack(paths, p.key), t('copies.putBackDone', { name: name(p) })))}>
                    <Undo2 className="w-3.5 h-3.5" aria-hidden="true" /> {t('copies.putBack')}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
