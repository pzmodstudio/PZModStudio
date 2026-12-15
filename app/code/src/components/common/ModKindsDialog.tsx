import React, { useEffect, useMemo, useState } from 'react';
import { Layers, Loader2, RefreshCw, X } from 'lucide-react';
import { useModeText } from '../../hooks/useModeText';
import { useDisk } from '../hub/useHubData';
import { TauriService } from '../../services/tauri';
import type { KeptVersionsSummary } from '../../types';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { formatBytes } from '../browse/common';
import { ModKindRow, modKinds } from '../../utils/modKinds';
import { MoreDetails } from './MoreDetails';
import { openFolderMap } from './FolderMapDialog';
import { openWikiPage } from '../../wiki/wikiEvents';

export const MOD_KINDS_EVENT = 'pzms-open-mod-kinds';
export const openModKinds = () => window.dispatchEvent(new CustomEvent(MOD_KINDS_EVENT));

const WHAT_IF = ['renamed', 'zomboidMoves', 'unsubscribed', 'copyDeleted', 'keptRemoved'] as const;

const sizeOf = (row: ModKindRow, measured: boolean, tm: (k: string, o?: Record<string, unknown>) => string) =>
  measured || row.kind === 'kept' ? tm('modKinds.countSize', { count: row.count, size: formatBytes(row.bytes) || '0 B' }) : '…';

const Entries: React.FC<{ row: ModKindRow; tm: (k: string, o?: Record<string, unknown>) => string }> = ({ row, tm }) =>
  row.entries.length === 0 ? null : (
    <MoreDetails label={tm('modKinds.folders', { count: row.entries.length })}>
      {row.entries.map((e) => (
        <div key={e.folder}>
          {e.folder} · {formatBytes(e.bytes)}
          {e.target ? `  →  ${e.target}` : ''}
        </div>
      ))}
    </MoreDetails>
  );

const Plain: React.FC<{ rows: ModKindRow[]; measured: boolean; tm: (k: string, o?: Record<string, unknown>) => string }> = ({ rows, measured, tm }) => (
  <ul className="flex flex-col gap-2">
    {rows.map((row) => (
      <li key={row.kind} className="text-xs text-slate-300 leading-relaxed">
        <b className="text-slate-100">{tm(`modKinds.kind.${row.kind}.name`)}</b> · <span className="text-slate-400">{sizeOf(row, measured, tm)}</span>
        <div>{tm(`modKinds.kind.${row.kind}.short`)}</div>
      </li>
    ))}
  </ul>
);

const Table: React.FC<{ rows: ModKindRow[]; measured: boolean; dev: boolean; tm: (k: string, o?: Record<string, unknown>) => string }> = ({ rows, measured, dev, tm }) => (
  <table className="w-full text-[11px] text-slate-300 border-collapse">
    <thead>
      <tr className="text-left text-slate-400">
        {['kind', 'who', 'what', 'size', 'loads'].map((c) => (
          <th key={c} className="font-bold py-1 pr-2 border-b border-slate-800">{tm(`modKinds.col.${c}`)}</th>
        ))}
      </tr>
    </thead>
    <tbody>
      {rows.map((row) => (
        <tr key={row.kind} className="align-top border-b border-slate-800/60">
          <td className="py-1.5 pr-2">
            <b className="text-slate-100">{tm(`modKinds.kind.${row.kind}.name`)}</b>
            <div className="text-slate-500">{tm(`modKinds.kind.${row.kind}.where`)}</div>
            {dev && row.place && <div className="font-mono text-[10px] text-slate-500 break-all">{row.place}</div>}
            {dev && <Entries row={row} tm={tm} />}
          </td>
          <td className="py-1.5 pr-2">{tm(`modKinds.kind.${row.kind}.who`)}</td>
          <td className="py-1.5 pr-2">{tm(`modKinds.kind.${row.kind}.what`)}</td>
          <td className="py-1.5 pr-2 whitespace-nowrap">{sizeOf(row, measured, tm)}</td>
          <td className="py-1.5">{tm(row.loads ? 'modKinds.yes' : 'modKinds.no')}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

const KindsBody: React.FC<{ paths: StudioPathsUI; onClose: () => void }> = ({ paths, onClose }) => {
  const { tm, mode, dev } = useModeText();
  const disk = useDisk(paths, true);
  const [kept, setKept] = useState<KeptVersionsSummary | null>(null);
  useEffect(() => {
    if (paths.is_valid) void TauriService.keptVersionsSummary(paths).then(setKept).catch(() => setKept(null));
  }, [paths]);
  const rows = useMemo(() => modKinds(disk.report, kept, paths.workshop_dir, paths.user_zomboid_dir), [disk.report, kept, paths]);
  const measured = disk.report !== null;
  return (
    <div role="dialog" aria-modal="true" aria-label={tm('modKinds.title')} data-tone="neutral" className="pz-dialog bg-slate-900 border border-slate-700 shadow-2xl w-full max-w-3xl p-5 flex flex-col gap-3 max-h-[88vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="pz-dialog-title text-sm font-bold text-slate-100 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-sky-300" aria-hidden="true" />
            {tm('modKinds.title')}
          </h3>
          <p className="pz-quiet text-[11px] text-slate-400 mt-1">{tm('modKinds.blurb')}</p>
        </div>
        <button type="button" className="text-slate-400 hover:text-slate-100" onClick={onClose} aria-label={tm('modKinds.close')}>
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="pz-quiet flex items-center gap-2 text-[11px] text-slate-400">
        {disk.busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : null}
        <span>{disk.busy ? tm('modKinds.measuring') : disk.failed ? tm('modKinds.measureFailed') : measured ? tm('modKinds.measured') : tm('modKinds.notMeasured')}</span>
        {!disk.busy && (
          <button type="button" className="flex items-center gap-1 text-sky-300 hover:text-sky-200" onClick={() => void disk.measure()}>
            <RefreshCw className="w-3 h-3" aria-hidden="true" />
            {tm('modKinds.measure')}
          </button>
        )}
        <button type="button" className="ml-auto text-sky-300 hover:text-sky-200" onClick={openFolderMap}>
          {tm('folderMap.open')}
        </button>
        <button type="button" className="text-sky-300 hover:text-sky-200" onClick={() => (onClose(), openWikiPage('mod-kinds'))}>
          {tm('wiki.readMore')}
        </button>
      </div>
      {mode === 'simple' ? <Plain rows={rows} measured={measured} tm={tm} /> : <Table rows={rows} measured={measured} dev={dev} tm={tm} />}
      <details className="pz-card border border-slate-800 bg-slate-950/40 px-3 py-2" open={mode !== 'simple'}>
        <summary className="text-[11px] font-bold text-sky-300 cursor-pointer select-none">{tm('modKinds.whatIf.title')}</summary>
        <dl className="mt-2 flex flex-col gap-2 text-[11px]">
          {WHAT_IF.map((q) => (
            <div key={q}>
              <dt className="font-bold text-slate-200">{tm(`modKinds.whatIf.${q}.q`)}</dt>
              <dd className="text-slate-300 leading-relaxed">{tm(`modKinds.whatIf.${q}.a`)}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
};

export const ModKindsHost: React.FC<{ paths: StudioPathsUI }> = ({ paths }) => {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener(MOD_KINDS_EVENT, show);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener(MOD_KINDS_EVENT, show);
      window.removeEventListener('keydown', esc);
    };
  }, []);
  if (!open) return null;
  return (
    <div className="pz-dialog-backdrop fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-6" onClick={() => setOpen(false)}>
      <KindsBody paths={paths} onClose={() => setOpen(false)} />
    </div>
  );
};
