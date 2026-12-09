import React, { createContext, useCallback, useContext } from 'react';
import { createPortal } from 'react-dom';
import { AppWin } from '../../utils/windows';
import { winMeta, winMinimise, winNavigate } from '../../services/windows';
import { DetailBody, DetailTarget } from '../browse/ModDetail';
import { WorkshopActions, useWorkshopActions } from '../browse/useWorkshopActions';
import { KeepActions, useKeepActions } from '../common/keep';
import { TauriService } from '../../services/tauri';
import { useViewerHost } from './viewerHost';

const ExploreContext = createContext<{ actions: WorkshopActions; keep: KeepActions } | null>(null);

/** One subscriber for every Workshop window (Steam check, the "it also needs" dialog, lists). */
export const ExploreHost: React.FC<{ active: boolean; children: React.ReactNode }> = ({ active, children }) => {
  const h = useViewerHost();
  const actions = useWorkshopActions({
    paths: h.paths,
    catalog: h.catalog,
    onInstalled: h.onInstalled,
    onSubscribed: h.onSubscribed,
    onUnsubscribed: h.onUnsubscribed,
    onCollectionProfile: h.onCollectionProfile,
    activeProfileName: h.activeProfileName,
    enabled: active,
  });
  const keep = useKeepActions(h.paths, h.profiles, h.onProfilesChanged, h.onNote);
  return (
    <ExploreContext.Provider value={{ actions, keep }}>
      {children}
      {typeof document !== 'undefined' &&
        createPortal(
          <>
            {actions.requirementsNode}
            {keep.node}
          </>,
          document.body,
        )}
    </ExploreContext.Provider>
  );
};

/** A Workshop page or collection, as on Explore; an item it links to opens in the same window (Back returns). */
export const ExploreViewer: React.FC<{ win: AppWin }> = ({ win }) => {
  const h = useViewerHost();
  const ctx = useContext(ExploreContext);
  const onMeta = useCallback((title: string, thumb?: string) => winMeta(win.id, { title, thumb }), [win.id]);
  if (!ctx) return null;
  const { actions, keep } = ctx;
  const target: DetailTarget = { kind: win.kind === 'collection' ? 'collection' : 'workshop', id: win.target };
  const open = (t: DetailTarget) => {
    if (t.kind === 'nexus') return TauriService.openExternalUrl(t.preview?.page_url ?? `https://www.nexusmods.com/projectzomboid/mods/${t.modId}`);
    winNavigate(win.id, { kind: t.kind, target: t.id, title: t.preview?.title ?? t.id, ...(t.preview?.preview_url ? { thumb: t.preview.preview_url } : {}) });
  };
  return (
    <div className="@container p-5">
      <DetailBody
        target={target}
        paths={h.paths}
        steamReady={actions.steamReady}
        onSubscribe={actions.handleSubscribe}
        canGoBack={false}
        onBack={() => {}}
        onClose={() => {}}
        onOpen={open}
        installedByItem={actions.installedByItem}
        stateByItem={actions.stateByItem}
        installedByNexusId={actions.installedByNexusId}
        onNexusDownload={(m) => void TauriService.openExternalUrl(`${m.page_url}?tab=files`)}
        onMakeProfile={h.onCollectionProfile ? (n, ids, c) => void actions.collectionToProfile(n, ids, c) : h.onMakeProfile}
        installedBuild={h.installedBuild}
        keep={keep}
        onShowInModList={(modId) => {
          winMinimise(win.id);
          h.onShowInModList(modId);
        }}
        onMeta={onMeta}
      />
    </div>
  );
};
