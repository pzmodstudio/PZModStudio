import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderOpen, FolderTree } from 'lucide-react';
import { Button, Heading, Panel } from '../../theme/ui';
import { formatBytes } from '../../utils/bytes';
import { STUDIO_HOME_OPEN_EVENT, StudioHomePlace, StudioHomeService, StudioHomeStatus } from '../../services/studioHome';
import type { StudioPathsUI } from './SettingsModule';
import { BridgeCard } from '../studioHome/BridgeCard';
import { BackCard } from '../studioHome/BackCard';
import { openFolderMap } from '../common/FolderMapDialog';
import { openGameBuilds } from '../builds/gameBuilds';
import { protectionWords } from '../builds/protection';
import { goTo } from '../common/goTo';

/**
 * Settings > The app: where the Studio keeps things now (its folder, or the usual places), each
 * place with its drive and size and a button to open it, what stays in Zomboid and why, and the
 * move into a Studio folder (the same guided dialog as the one-time offer).
 */
export const StudioHomeCard: React.FC<{ paths: StudioPathsUI }> = ({ paths }) => {
  const { t, i18n } = useTranslation();
  const w = protectionWords(i18n.language);
  const [status, setStatus] = useState<StudioHomeStatus | null>(null);
  const [places, setPlaces] = useState<StudioHomePlace[] | null>(null);

  const read = useCallback(() => {
    if (!paths.is_valid) return;
    void StudioHomeService.status(paths).then(setStatus, () => undefined);
    void StudioHomeService.places(paths).then(setPlaces, () => setPlaces([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paths.is_valid, paths.user_zomboid_dir]);
  useEffect(read, [read]);

  const openMove = () => window.dispatchEvent(new CustomEvent(STUDIO_HOME_OPEN_EVENT, { detail: { mode: 'move', initial: status?.moving_to ?? null } }));
  const left = status?.journal?.phase === 'done' ? status.journal.left : [];

  return (
    <Panel data-help="settings.app.studioHome" className="p-4 space-y-3">
      <Heading as="h2" className="text-sm">
        <FolderTree className="w-4 h-4 text-info" aria-hidden="true" /> {w.storage}
      </Heading>
      {status && <p className="text-[11px] font-semibold text-ink-1">{status.mode === 'home' ? t('layout.nowOne') : w.standard}</p>}
      {status?.recovery && <p role="alert" className="text-warn-300">{w.recovery(status.recovery)}</p>}
      <p className="pz-quiet text-[11px] text-slate-400">
        {status?.mode === 'home' ? t('studioHome.cardHome', { folder: status.home ?? '' }) : t('studioHome.cardLegacy')}
      </p>
      {status?.mode === 'home' && !status.home_exists && <p role="alert" className="text-[11px] text-amber-300">{t('studioHome.cardMissing', { folder: status.home ?? '' })}</p>}
      {status && !status.recovery && <section className="space-y-2">
        <strong>{w.category}</strong>
        <p className="text-ink-3 text-xs">{w.choose}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" kind="quiet" onClick={()=>openGameBuilds('freeze')}>Frozen</Button>
          <Button size="sm" kind="quiet" onClick={()=>void goTo({screen:'SETTINGS',sub:'APP',target:'settings.app.kept'})}>{w.versions}</Button>
          <Button size="sm" kind="quiet" onClick={()=>void goTo({screen:'SETTINGS',sub:'LOOK',target:'settings.look.media'})}>{w.media}</Button>
          <Button kind="quiet" size="sm" onClick={()=>openGameBuilds('space')}>{w.check}</Button>
        </div>
      </section>}
      <details className="space-y-2">
      <summary className="font-bold cursor-pointer">{w.locations}</summary>
      <ul className="flex flex-col gap-1 text-[11px]">
        {(places ?? []).map((p) => (
          <li key={`${p.kind}:${p.path}`} className="flex items-center gap-2 px-2 py-1 rounded border border-slate-800">
            <span className="w-40 shrink-0 text-slate-200">
              {t(`studioHome.place_${p.kind}`)}
              {p.zomboid && <span className="text-slate-500"> · {p.zomboid.split(/[\\/]/).pop()}</span>}
            </span>
            <span className="font-mono text-slate-400 truncate flex-1" title={p.path}>
              {p.path}
            </span>
            <span className="text-slate-400 shrink-0">{p.drive}</span>
            <span className="text-slate-300 shrink-0 w-16 text-right">{formatBytes(p.bytes)}</span>
            {p.exists && (
              <button type="button" onClick={() => void StudioHomeService.open(paths, p.path).catch(() => undefined)} className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 cursor-pointer" aria-label={t('studioHome.open')} title={t('studioHome.open')}>
                <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="pz-quiet text-[11px] text-slate-500">{t('studioHome.cardStays')}</p>
      {left.length > 0 && (
        <details className="text-[11px] text-amber-200">
          <summary className="cursor-pointer">{t('studioHome.cardLeft', { count: left.length })}</summary>
          <ul className="font-mono text-slate-400 mt-1">
              {left.map((l) => (
              <li key={l} className="truncate">{l}</li>
            ))}
          </ul>
        </details>
      )}
      </details>
      {status && !status.recovery && <details open={!!status.moving_to || !!status.restart_needed || undefined} className="space-y-2">
      <summary className="cursor-pointer font-bold">{w.advanced}</summary>
      {status?.mode === 'legacy' && (
        <div className="flex flex-wrap items-center gap-2">
          <Button kind="quiet" size="sm" onClick={openMove}>
            <FolderTree className="w-3 h-3" aria-hidden="true" /> {status.moving_to ? t('studioHome.finish') : t('studioHome.moveOffer')}
          </Button>
          {status.declined && <span className="pz-quiet text-[11px] text-slate-500">{t('studioHome.cardDeclined')}</span>}
        </div>
      )}
      {status && <BackCard paths={paths} oneFolder={status.mode === 'home' && !status.restart_needed} onChanged={read} />}
      </details>}
      <div>
        <Button kind="quiet" size="sm" onClick={openFolderMap}>
          <FolderTree className="w-3 h-3" aria-hidden="true" /> {t('folderMap.open')}
        </Button>
      </div>
      {status && !status.recovery && <BridgeCard paths={paths} />}
    </Panel>
  );
};
