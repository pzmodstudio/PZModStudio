import React from 'react';
import { useTranslation } from 'react-i18next';
import { FolderOpen } from 'lucide-react';
import type { DiskReport } from '../../../types';
import type { StudioPathsUI } from '../../settings/SettingsModule';
import { TauriService } from '../../../services/tauri';
import { bytesText, folderRows } from '../hubData';
import { Muted } from './common';

/** The game's folders and the Studio's, measured with the collection; each opens in Explorer. */
export const FoldersWidget: React.FC<{ paths: StudioPathsUI; report: DiskReport | null }> = ({ paths, report }) => {
  const { t, i18n } = useTranslation();
  if (!report) return <Muted>{t('hub.folders.waiting')}</Muted>;
  const rows = folderRows(report);
  return (
    <div className="flex flex-col">
      <div className="hub-flow">
      {rows.map((r) => (
        <div key={r.key} className="hub-row">
          <span className="min-w-0 truncate" title={r.path ?? undefined}>
            {r.key === 'studio' ? t('hub.folders.studio') : t(`disk.folder.${r.key}`)}
          </span>
          <span className="hub-r">{bytesText(r.bytes, i18n.language)}</span>
          {r.path && (
            <button type="button" onClick={() => void TauriService.openModFolder(paths, r.path!)} title={t('disk.openFolder')} className="p-1 rounded text-slate-400 hover:text-slate-100 cursor-pointer">
              <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      ))}
      </div>
      <div className="flex flex-wrap gap-x-6">
      {report.disks.map((d) => (
        <div key={d.name} className="pz-quiet text-[11px] text-slate-400 pt-2">
          {t('hub.folders.disk', { disk: d.name, free: bytesText(d.free_bytes, i18n.language), total: bytesText(d.total_bytes, i18n.language) })}
        </div>
      ))}
      </div>
    </div>
  );
};
