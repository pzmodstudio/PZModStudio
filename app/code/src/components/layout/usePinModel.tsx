import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppWindow, Archive, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ExternalLink, EyeOff, Globe, Layers, Library, Network, Pin as PinIcon, PinOff, Puzzle, Server, Star } from 'lucide-react';
import type { ModInfo, StudioPathsUI } from '../../types';
import { TauriService } from '../../services/tauri';
import { getPins, pinMenuItem, savePins, unpinLabel, usePins } from '../../services/pins';
import { getTaskbar } from '../../services/taskbar';
import { usePinImages } from '../../hooks/usePinImages';
import { Pin, PinKind, PinKnown, pinGone, pinKey, removePin, stepPin } from '../../utils/pins';
import { StarredEntry, atHand } from '../../utils/starred';
import { MenuItem, useContextMenu } from '../common/ContextMenu';
import { openModWindow } from '../windows/open';

const KIND_ICONS: Record<PinKind, React.ElementType> = { mod: Puzzle, profile: Layers, save: Archive, server: Server, join: Network, collection: Library, workshop: Globe, module: PinIcon };

export interface PinHostProps {
  paths?: StudioPathsUI;
  mods: ModInfo[];
  /** null until read. */
  profiles: { id: string; name: string }[] | null;
  starred: StarredEntry[];
  hasActiveProfile: boolean;
  /** Re-reads saves and servers when the screen changes (one may have gone meanwhile). */
  activeTab: string;
  moduleOf: (id: string) => { label: string; icon: React.ElementType } | null;
  locked: (pin: Pin) => boolean;
  onOpen: (pin: Pin) => void;
  onOpenAllFavorites?: () => void;
}

/** What the column's pins and the bar's pins share: what each points at, its name, picture and menus. */
export function usePinModel({ paths, mods, profiles, starred, hasActiveProfile, activeTab, moduleOf, locked, onOpen, onOpenAllFavorites }: PinHostProps, hideTip: () => void) {
  const { t } = useTranslation();
  const state = usePins();
  const showMenu = useContextMenu();

  // Saves and servers are read here; mods and profiles come from the app.
  const needSaves = state.pins.some((p) => p.kind === 'save');
  const needServers = state.pins.some((p) => p.kind === 'server');
  const [saves, setSaves] = useState<Set<string> | null>(null);
  const [servers, setServers] = useState<Set<string> | null>(null);
  useEffect(() => {
    if (!paths?.is_valid || (!needSaves && !needServers)) return;
    let off = false;
    const read = async () => {
      if (needSaves) {
        const names = await TauriService.saveNames(paths).catch(() => null);
        if (!off) setSaves(names ? new Set(names.filter((n) => !n.startsWith('bin:'))) : null);
      }
      if (needServers) {
        const list = (await TauriService.listServerConfigs(paths.user_zomboid_dir).catch(() => null)) as { name: string }[] | null;
        if (!off) setServers(list ? new Set(list.map((s) => s.name)) : null);
      }
    };
    void read();
    window.addEventListener('focus', read);
    return () => {
      off = true;
      window.removeEventListener('focus', read);
    };
  }, [paths, needSaves, needServers, activeTab]);

  const byMod = useMemo(() => new Map(mods.map((m) => [m.mod_id, m])), [mods]);
  const known: PinKnown = useMemo(
    () => ({
      mod: mods.length > 0 ? new Set(mods.filter((m) => !m.not_installed).map((m) => m.mod_id)) : null,
      profile: profiles ? new Set(profiles.map((p) => p.id)) : null,
      save: saves,
      server: servers,
      module: new Set(['HOME', 'PROFILES', 'SAVES', 'MONITOR', 'MOD_LIST', 'WHATS_NEW', 'HEALTH', 'BROWSE', 'DOWNLOADS', 'MAPS', 'MERGER', 'DEVELOPER', 'SERVERS', 'SETTINGS']),
    }),
    [mods, profiles, saves, servers],
  );

  const pinned = new Set(state.pins.map(pinKey));
  const { here, elsewhere } = atHand(starred);
  const favs = hasActiveProfile ? here.filter((e) => e.modId && !pinned.has(`mod:${e.modId}`)) : [];
  const favPins: Pin[] = favs.map((e) => ({ kind: 'mod', id: e.modId!, name: e.name }));

  const wants = useMemo(
    () =>
      [...state.pins, ...favPins]
        .filter((p) => p.kind === 'mod' || p.kind === 'collection' || p.kind === 'workshop')
        .map((p) => (p.kind === 'mod' ? { key: pinKey(p), mod: byMod.get(p.id) } : { key: pinKey(p), workshopId: p.img ? null : p.id }))
        .filter((w) => ('mod' in w ? !!w.mod : !!w.workshopId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.pins, favPins.map(pinKey).join(), byMod],
  );
  const pics = usePinImages(paths, wants);

  const nameOf = (p: Pin): string =>
    p.kind === 'module' ? moduleOf(p.id)?.label ?? p.name : p.kind === 'mod' ? byMod.get(p.id)?.name ?? p.name : p.kind === 'profile' ? profiles?.find((x) => x.id === p.id)?.name ?? p.name : p.name;
  const iconOf = (p: Pin): React.ElementType => (p.kind === 'module' ? moduleOf(p.id)?.icon : undefined) ?? KIND_ICONS[p.kind];

  /** A pinned or starred mod also opens in a window of its own. */
  const windowItem = (p: Pin, gone: boolean): MenuItem[] =>
    p.kind === 'mod' && !gone ? [{ label: t('windows.openInWindow'), icon: AppWindow, slot: 'NE', onSelect: () => openModWindow(p.id, nameOf(p)) }] : [];
  /** `back`/`forward`: the step names, Up/Down in the column, Left/Right in the bar (`sideways`). */
  const pinMenu = (e: React.MouseEvent, p: Pin, gone: boolean, steps: { back: string; forward: string; sideways?: boolean } = { back: t('nav.custom.moveUp'), forward: t('nav.custom.moveDown') }) => {
    hideTip();
    const key = pinKey(p);
    const at = state.pins.findIndex((x) => pinKey(x) === key);
    const items: MenuItem[] = [
      ...(gone ? [] : [{ label: t('nav.pins.open'), icon: ExternalLink, slot: 'N' as const, disabled: locked(p), disabledReason: t('nav.locked'), onSelect: () => onOpen(p) }]),
      ...windowItem(p, gone),
      { label: steps.back, icon: steps.sideways ? ArrowLeft : ArrowUp, slot: 'W', disabled: at <= 0, separatorBefore: !gone, onSelect: () => savePins(stepPin(getPins(), key, -1)) },
      { label: steps.forward, icon: steps.sideways ? ArrowRight : ArrowDown, disabled: at >= state.pins.length - 1, onSelect: () => savePins(stepPin(getPins(), key, 1)) },
      { label: unpinLabel(), icon: PinOff, danger: true, slot: 'SE', separatorBefore: true, onSelect: () => savePins(removePin(getPins(), key)) },
    ];
    showMenu(e, items, { label: nameOf(p), icon: iconOf(p), image: p.img });
  };
  const favMenu = (e: React.MouseEvent, p: Pin) => {
    hideTip();
    showMenu(e, [
      { label: t('nav.pins.open'), icon: ExternalLink, slot: 'N', onSelect: () => onOpen(p) },
      ...windowItem(p, false),
      pinMenuItem(p, false),
      ...(getTaskbar().on ? [{ label: t('nav.pins.hideFavsBar'), icon: EyeOff, onSelect: () => savePins({ ...getPins(), favorites: false }) }] : []),
      ...(onOpenAllFavorites ? [{ label: t('starred.openAll'), icon: Star, separatorBefore: true, onSelect: onOpenAllFavorites }] : []),
    ], { label: nameOf(p), icon: iconOf(p), image: p.img });
  };
  const toggleFavs = () => {
    hideTip();
    savePins({ ...getPins(), favorites: !state.favorites });
  };
  const hasFavs = hasActiveProfile && (favs.length > 0 || (elsewhere > 0 && !!onOpenAllFavorites));

  return { state, pinned, favPins, elsewhere, hasFavs, pics, known, nameOf, iconOf, pinMenu, favMenu, toggleFavs, gone: (p: Pin) => pinGone(p, known), locked, onOpen, onOpenAllFavorites };
}
