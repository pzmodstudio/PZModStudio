import { createContext, useContext } from 'react';
import type { AppInstance, CatalogModSummary, GameInstall, HealthIssue, ModErrorStat, ModInfo } from '../../types';
import type { StudioPathsUI } from '../settings/SettingsModule';
import type { SubscribeTarget } from '../browse/useWorkshopActions';

/** What the windows need from the app: they live above the screens, so they keep working on any screen. */
export interface ViewerHost {
  companion?: React.ReactNode;
  paths: StudioPathsUI;
  mods: ModInfo[];
  profiles: AppInstance[];
  catalog: CatalogModSummary[];
  catalogById?: Map<string, CatalogModSummary>;
  healthIssues: HealthIssue[] | null;
  errorStats?: Map<string, ModErrorStat>;
  loadTimes?: Map<string, number>;
  gameShares?: Map<string, number>;
  installedBuild: string | null;
  /** Steam's view of the install (when it last updated), for a mod's diagnosis. */
  install?: GameInstall | null;
  activeProfileName: string | null;
  onToggleMod: (modId: string) => void;
  onApplyList: (mods: ModInfo[]) => void;
  onOpenMerger?: (relativePath: string) => void;
  onGoToHealth?: (issue?: HealthIssue) => void;
  onShowInModList: (modId: string) => void;
  onShowProfiles: (profileId: string) => void;
  onSearchInBrowser?: (text: string) => void;
  onInstalled: () => void;
  onSubscribed?: (workshopIds: string[], target?: SubscribeTarget) => void;
  onUnsubscribed?: (modIds: string[]) => void;
  onCollectionProfile?: (name: string, workshopIds: string[], collectionId?: string) => Promise<string | null>;
  onMakeProfile?: (name: string, workshopIds: string[]) => void;
  onProfilesChanged?: () => void;
  onNote?: (message: string) => void;
}

export const ViewerHostContext = createContext<ViewerHost | null>(null);
export const useViewerHost = (): ViewerHost => {
  const h = useContext(ViewerHostContext);
  if (!h) throw new Error('window outside its host');
  return h;
};
