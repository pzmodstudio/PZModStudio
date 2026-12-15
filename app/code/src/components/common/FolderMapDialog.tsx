import React, { useEffect, useMemo, useState } from 'react';
import { FolderTree, Link2, Loader2, RefreshCw, X } from 'lucide-react';
import { useModeText } from '../../hooks/useModeText';
import { useDisk } from '../hub/useHubData';
import { TauriService } from '../../services/tauri';
import { StudioHomePlace, StudioHomeService, StudioHomeStatus } from '../../services/studioHome';
import { BridgeStatus, ZomboidBridgeService } from '../../services/zomboidBridge';
import type { KeptVersionsSummary } from '../../types';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { formatBytes } from '../browse/common';
import { MapNode, folderMap } from '../../utils/folderMap';
import { MoreDetails } from './MoreDetails';
import { openWikiPage } from '../../wiki/wikiEvents';

export const FOLDER_MAP_EVENT = 'pzms-open-folder-map';
export const openFolderMap = () => window.dispatchEvent(new CustomEvent(FOLDER_MAP_EVENT));

type Tm = (k: string, o?: Record<string, unknown>) => string;

const Node: React.FC<{ n: MapNode; tm: Tm; dev: boolean; depth: number }> = ({ n, tm, dev, depth }) => {
  const label = n.label.includes('.') ? tm(n.label) : n.label;
  return (
    <li className={depth ? 'ml-4 pl-3 border-l border-slate-800' : ''}>
      <div className="py-1 text-[11px]">
        <span className="font-bold text-slate-100">{label}</span>
        <span className="text-slate-400"> · {n.bytes == null ? tm('folderMap.notMeasured') : formatBytes(n.bytes) || '0 B'}</span>
        <span className="text-slate-400"> · {tm(`folderMap.who.${n.who}`)}</span>
        <span className="text-slate-400"> · {tm(n.loads ? 'folderMap.loads' : 'folderMap.notLoads')}</span>
        {n.link && (
          <div className="flex items-center gap-1 text-sky-300">
            <Link2 className="w-3 h-3" aria-hidden="true" /> {tm(n.bridge ? 'folderMap.bridge' : 'folderMap.link')}
          </div>
        )}
        {(n.path || n.link) &&
          (dev ? (
            <div className="font-mono text-[10px] text-slate-500 break-all">
              {n.path ?? tm('folderMap.usualPlaces')}
              {n.link ? `  →  ${n.link}` : ''}
            </div>
          ) : (
            <MoreDetails>
              {n.path ?? tm('folderMap.usualPlaces')}
              {n.link ? `  →  ${n.link}` : ''}
            </MoreDetails>
          ))}
      </div>
      {n.children.length > 0 && (
        <ul>
          {n.children.map((c) => (
            <Node key={c.key} n={c} tm={tm} dev={dev} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  );
};

const MapBody: React.FC<{ paths: StudioPathsUI; onClose: () => void }> = ({ paths, onClose }) => {
  const { tm, dev } = useModeText();
  const disk = useDisk(paths, true);
  const [home, setHome] = useState<StudioHomeStatus | null>(null);
  const [places, setPlaces] = useState<StudioHomePlace[]>([]);
  const [bridge, setBridge] = useState<BridgeStatus | null>(null);
  const [kept, setKept] = useState<KeptVersionsSummary | null>(null);
  useEffect(() => {
    if (!paths.is_valid) return;
    void StudioHomeService.status(paths).then(setHome, () => undefined);
    void StudioHomeService.places(paths).then(setPlaces, () => setPlaces([]));
    void ZomboidBridgeService.status(paths).then(setBridge, () => undefined);
    void TauriService.keptVersionsSummary(paths).then(setKept, () => setKept(null));
  }, [paths]);
  const nodes = useMemo(
    () => folderMap({ studioHome: home?.mode === 'home' ? home.home : null, places, bridge, disk: disk.report, kept, workshopDir: paths.workshop_dir }),
    [home, places, bridge, disk.report, kept, paths.workshop_dir],
  );
  return (
    <div role="dialog" aria-modal="true" aria-label={tm('folderMap.title')} data-tone="neutral" className="pz-dialog bg-slate-900 border border-slate-700 shadow-2xl w-full max-w-3xl p-5 flex flex-col gap-3 max-h-[88vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="pz-dialog-title text-sm font-bold text-slate-100 flex items-center gap-1.5">
            <FolderTree className="w-4 h-4 text-emerald-300" aria-hidden="true" /> {tm('folderMap.title')}
          </h3>
          <p className="pz-quiet text-[11px] text-slate-400 mt-1">{tm('folderMap.blurb')}</p>
        </div>
        <button type="button" className="text-slate-400 hover:text-slate-100" onClick={onClose} aria-label={tm('studioHome.close')}>
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="pz-quiet flex items-center gap-2 text-[11px] text-slate-400">
        {disk.busy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
        <span>{disk.busy ? tm('modKinds.measuring') : disk.report ? tm('modKinds.measured') : tm('modKinds.notMeasured')}</span>
        {!disk.busy && (
          <button type="button" className="flex items-center gap-1 text-sky-300 hover:text-sky-200" onClick={() => void disk.measure()}>
            <RefreshCw className="w-3 h-3" aria-hidden="true" /> {tm('modKinds.measure')}
          </button>
        )}
        <button type="button" className="ml-auto text-sky-300 hover:text-sky-200" onClick={() => (onClose(), openWikiPage('folders'))}>
          {tm('wiki.readMore')}
        </button>
      </div>
      <ul>
        {nodes.map((n) => (
          <Node key={n.key} n={n} tm={tm} dev={dev} depth={0} />
        ))}
      </ul>
    </div>
  );
};

export const FolderMapHost: React.FC<{ paths: StudioPathsUI }> = ({ paths }) => {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener(FOLDER_MAP_EVENT, show);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener(FOLDER_MAP_EVENT, show);
      window.removeEventListener('keydown', esc);
    };
  }, []);
  if (!open) return null;
  return (
    <div className="pz-dialog-backdrop fixed inset-0 bg-black/70 backdrop-blur-sm z-[55] flex items-center justify-center p-6" onClick={() => setOpen(false)}>
      <MapBody paths={paths} onClose={() => setOpen(false)} />
    </div>
  );
};
