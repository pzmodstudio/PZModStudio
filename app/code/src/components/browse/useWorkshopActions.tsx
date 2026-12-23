import { useCallback, useEffect, useMemo, useState } from 'react';
import i18next from 'i18next';
import { AppInstance, CatalogModSummary, DownloadOrigin, RequiredChain, WorkshopInstallState, WorkshopItem } from '../../types';
import { TauriService, reportBackendError } from '../../services/tauri';
import { StudioPathsUI } from '../settings/SettingsModule';
import { SubscribeRequirements } from './SubscribeRequirements';
import { ask, inform } from '../common/ask';

export type SubscribeTarget = { profileId: string; enable: boolean };

export interface WorkshopActionsInput {
  paths: StudioPathsUI;
  catalog: CatalogModSummary[];
  onInstalled: () => void;
  onSubscribed?: (workshopIds: string[], target?: SubscribeTarget) => void;
  onUnsubscribed?: (modIds: string[]) => void;
  onCollectionProfile?: (name: string, workshopIds: string[], collectionId?: string) => Promise<string | null>;
  activeProfileName?: string | null;
  /** False until a page needs Steam: no check before then. */
  enabled?: boolean;
}

/** What Explore's pages need to subscribe (with what an item requires), shared by Explore and its windows. */
export function useWorkshopActions({ paths, catalog, onInstalled, onSubscribed, onUnsubscribed, onCollectionProfile, activeProfileName = null, enabled = true }: WorkshopActionsInput) {
  const installedByItem = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const m of catalog) {
      // A copy the game ignores (another item ships the same mod id) is still a subscribed, installed item.
      if (m.source.kind === 'workshop') map.set(m.source.workshop_id, [...(map.get(m.source.workshop_id) ?? []), m.id]);
    }
    return map;
  }, [catalog]);
  const stateByItem = useMemo(() => {
    const map = new Map<string, WorkshopInstallState>();
    for (const m of catalog) if (m.source.kind === 'workshop' && m.workshop_state) map.set(m.source.workshop_id, m.workshop_state);
    return map;
  }, [catalog]);
  const installedByNexusId = useMemo(() => {
    const map = new Map<number, string[]>();
    for (const m of catalog) if (m.origin?.kind === 'nexus' && !m.shadowed_by) map.set(m.origin.mod_id, [...(map.get(m.origin.mod_id) ?? []), m.id]);
    return map;
  }, [catalog]);

  // Subscribing needs the Steam client, not a key: ask it once whether it is there.
  const [steamReady, setSteamReady] = useState(false);
  useEffect(() => {
    if (!enabled || !paths.is_valid) return;
    let cancelled = false;
    const check = () => TauriService.steamClientReady(paths).then((ready) => !cancelled && setSteamReady(ready));
    void check();
    // Steam started after the Studio: ask again when the window comes back to the front.
    window.addEventListener('focus', check);
    window.addEventListener('pz-steam-mode', check);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', check);
      window.removeEventListener('pz-steam-mode', check);
    };
  }, [paths, enabled]);

  /**
   * What a subscription needs too, asked before it is made: the dialog resolves with the extra
   * items to subscribe to, or null when the player cancels.
   */
  const [requirements, setRequirements] = useState<{ chain: RequiredChain; resolve: (extra: string[] | null) => void; ids: string[] } | null>(null);
  const askRequirements = useCallback(
    async (ids: string[]): Promise<string[] | null> => {
      const chain = await TauriService.workshopRequirements(ids);
      if (!chain) return [];
      const missing = chain.items.filter((n) => !installedByItem.has(n.workshop_id));
      if (missing.length === 0 && chain.unread.length === 0) return [];
      return await new Promise<string[] | null>((resolve) => setRequirements({ chain, resolve, ids }));
    },
    [installedByItem]
  );

  const handleSubscribe = useCallback(
    async (ids: string[], subscribe: boolean, origin?: DownloadOrigin, target?: SubscribeTarget) => {
      try {
        // Many at once into the profile that is on is rarely what is meant: say where they go.
        if (subscribe && !target && ids.length >= 5 && activeProfileName && !(await ask(i18next.t('browse.subscribeIntoActive', { count: ids.length, profile: activeProfileName })))) {
          throw new Error('cancelled');
        }
        // What it needs comes in the same subscription, if the player says so.
        let extra: string[] = [];
        // A collection going into a profile of its own brings its requirements itself (its author
        // put them in), and reading hundreds of pages only gets Steam to refuse most of them.
        if (subscribe && !target) {
          const answer = await askRequirements(ids);
          if (answer === null) throw new Error('cancelled');
          extra = answer.filter((id) => !ids.includes(id));
        }
        const all = [...ids, ...extra];
        // Where it came from, for the Downloads page: Explore unless a collection or list says otherwise.
        const outcome = await TauriService.workshopSubscribe(paths, all, subscribe, subscribe ? origin ?? { kind: 'explore' } : undefined);
        if (outcome.failed.length > 0) {
          reportBackendError(
            subscribe ? 'Subscribing' : 'Unsubscribing',
            i18next.t('browse.subscribePartial', { failed: outcome.failed.length, total: all.length, reason: outcome.failed[0][1] })
          );
        }
        // Steam downloads in the background; pick up whatever has landed, and watch for the rest.
        onInstalled();
        if (subscribe && outcome.done.length > 0) onSubscribed?.(outcome.done, target);
        if (!subscribe && outcome.done.length > 0) onUnsubscribed?.(outcome.done.flatMap((id) => installedByItem.get(id) ?? []));
        // Nothing went through: the button must not say it did.
        if (outcome.done.length === 0) throw new Error('none subscribed');
      } catch (err) {
        if (!(err instanceof Error && (err.message === 'none subscribed' || err.message === 'cancelled'))) {
          reportBackendError(subscribe ? 'Subscribing' : 'Unsubscribing', err);
        }
        throw err;
      }
    },
    [paths, onInstalled, onSubscribed, onUnsubscribed, installedByItem, askRequirements, activeProfileName]
  );

  /**
   * A collection as a profile of its own: made now with what is installed, switched on; what is
   * missing is subscribed to and joins it, switched on, as Steam downloads it. The profile on stays on.
   */
  const collectionToProfile = useCallback(
    async (name: string, workshopIds: string[], collectionId?: string) => {
      if (!onCollectionProfile) return;
      const profileId = await onCollectionProfile(name, workshopIds, collectionId);
      if (!profileId) return;
      let missing = workshopIds.filter((id) => !installedByItem.has(id));
      // A collection can list other collections, and items Steam no longer has: neither ever lands
      // as a mod, so waiting for them would keep the downloads bar at "148 of 149" for hours.
      const details = await TauriService.workshopDetails(missing).catch(() => [] as WorkshopItem[]);
      const notMods = new Set(details.filter((d) => d.is_collection || !d.found || d.banned).map((d) => d.workshop_id));
      missing = missing.filter((id) => !notMods.has(id));
      if (missing.length === 0) return;
      // The profile's own name (the player may have typed another), for the Downloads page.
      const made = await TauriService.listInstances(paths.user_zomboid_dir).catch(() => [] as AppInstance[]);
      const profile = made.find((p) => p.id === profileId)?.name ?? name;
      await handleSubscribe(missing, true, { kind: 'collection_profile', collection: name, profile }, { profileId, enable: true }).catch((err) => {
        // Closed the dialog of what they also need: nothing was subscribed, and it can be taken up again.
        if (err instanceof Error && err.message === 'cancelled') void inform(i18next.t('browse.collectionNotSubscribed'));
      });
    },
    [onCollectionProfile, installedByItem, handleSubscribe, paths]
  );

  const requirementsNode = requirements ? (
    <SubscribeRequirements
      titles={requirements.chain.asked.length > 0 ? requirements.chain.asked.map((a) => a.title) : requirements.ids}
      chain={requirements.chain}
      installed={new Set(installedByItem.keys())}
      onSubscribe={(extra) => {
        requirements.resolve(extra);
        setRequirements(null);
      }}
      onRetry={async () => {
        // Only the pages that could not be read, added to what was.
        const unread = requirements.chain.unread;
        const again = await TauriService.workshopRequirements(unread);
        if (!again) return;
        const known = new Set(requirements.chain.items.map((n) => n.workshop_id));
        setRequirements({
          ...requirements,
          chain: {
            ...requirements.chain,
            items: [...requirements.chain.items, ...again.items.filter((n) => !known.has(n.workshop_id))],
            unread: again.unread,
            cut_short: requirements.chain.cut_short || again.cut_short,
          },
        });
      }}
      onCancel={() => {
        requirements.resolve(null);
        setRequirements(null);
      }}
    />
  ) : null;

  return { installedByItem, stateByItem, installedByNexusId, steamReady, handleSubscribe, collectionToProfile, requirementsNode };
}

export type WorkshopActions = ReturnType<typeof useWorkshopActions>;
