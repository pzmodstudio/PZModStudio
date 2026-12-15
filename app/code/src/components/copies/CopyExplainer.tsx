import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, FolderOpen, HardDrive } from 'lucide-react';
import type { StudioPathsUI } from '../../types';
import { CopiesApi, openStudioCopies, useCopyPlaces } from '../../services/studioCopies';
import { CopyKind, explainerFacts } from '../../utils/copies';
import { sizeText } from '../../utils/downloads';

/**
 * Where a feature that makes a copy says what it is, what it is for, where it lives, what it
 * takes now (measured) with the drive's free space, and where to delete it.
 */
export const CopyExplainer: React.FC<{ paths: StudioPathsUI; kind: CopyKind; className?: string }> = ({ paths, kind, className = '' }) => {
  const { t } = useTranslation();
  const { places, loading } = useCopyPlaces(paths, [kind]);
  const facts = places ? explainerFacts(places, kind) : null;
  const one = places?.find((p) => p.kind === kind && facts?.path === p.path);
  const link = 'inline-flex items-center gap-1 underline hover:text-slate-100 cursor-pointer';
  return (
    <div className={`pz-quiet pz-note pz-surface-paper rounded-md border border-slate-800 bg-slate-900/40 px-3 py-2 text-[11px] text-slate-400 flex gap-2 leading-relaxed ${className}`}>
      <HardDrive className="w-4 h-4 shrink-0 text-sky-400 mt-0.5" aria-hidden="true" />
      <div className="space-y-0.5 min-w-0">
        <div>
          <span className="font-semibold text-slate-200">{t(`copies.kind.${kind}`)}</span>: {t(`copies.what.${kind}`)}
        </div>
        <div>{t(`copies.for.${kind}`)}</div>
        <div className="text-slate-300">
          {!facts
            ? loading
              ? t('copies.block.measuring')
              : null
            : facts.count === 0
              ? t('copies.block.none')
              : [
                  facts.count > 1 ? t('copies.block.many', { count: facts.count }) : null,
                  t('copies.block.size', { size: sizeText(facts.bytes) || '0 KB', disk: facts.disk ?? '?' }),
                  facts.shared > 0 ? t('copies.block.shared', { size: sizeText(facts.shared) }) : null,
                  facts.free != null ? t('copies.block.free', { free: sizeText(facts.free) }) : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
        </div>
        {one && <div className="font-mono text-[10.5px] text-slate-500 truncate" title={one.path}>{one.path}</div>}
        <div className="flex flex-wrap gap-x-3">
          {one && (
            <button type="button" className={link} onClick={() => void CopiesApi.open(paths, one.key).catch(() => undefined)}>
              <FolderOpen className="w-3 h-3" aria-hidden="true" /> {t('copies.open')}
            </button>
          )}
          {!!facts?.count && (
            <button type="button" className={link} onClick={openStudioCopies}>
              {t('copies.block.howDelete')} <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
