import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Puzzle } from 'lucide-react';
import { ModMeta, STUDIO_LINK_MOD_ID, profileMembers } from '../../types';
import { AppWin } from '../../utils/windows';
import { winMinimise, winNavigate } from '../../services/windows';
import { TauriService } from '../../services/tauri';
import { ModInspector } from '../load_order/ModInspector';
import { issuesByModOf } from '../load_order/modFacets';
import { findInstalledDependencyInMods } from '../load_order/modLookup';
import { openWorkshopWindow } from './open';
import { useViewerHost } from './viewerHost';
import { sharedModMenu, useShapedItems } from '../mods/ModItem';
import { isStudioMod } from '../../utils/studioMods';

/** An installed mod, as the Mod List's detail shows it; a mod it names opens in the same window (Back returns). */
export const ModViewer: React.FC<{ win: AppWin }> = ({ win }) => {
  const { t } = useTranslation();
  const h = useViewerHost();
  const mod = h.mods.find((m) => m.mod_id === win.target) ?? null;
  const issues = useMemo(() => issuesByModOf(h.healthIssues), [h.healthIssues]);
  const shapedInput = useMemo(() => [{ id: win.target, mod }], [win.target, mod]);
  const shaped = useShapedItems(shapedInput);
  const [meta, setMeta] = useState<ModMeta | null>(null);
  useEffect(() => {
    let live = true;
    void TauriService.modMeta(h.paths).then((m) => live && setMeta(m)).catch(() => {});
    return () => {
      live = false;
    };
  }, [h.paths]);

  if (!mod) {
    return (
      <div className="pz-quiet h-full flex flex-col items-center justify-center gap-2 p-6 text-center text-xs text-slate-400">
        <Puzzle className="w-6 h-6 text-slate-600" aria-hidden="true" />
        {t('windows.modGone', { id: win.target })}
      </div>
    );
  }
  const go = (id: string) => {
    const m = h.mods.find((x) => x.mod_id === id);
    winNavigate(win.id, { kind: 'mod', target: id, title: m?.name || id });
  };
  const showInList = (id: string) => {
    winMinimise(win.id);
    h.onShowInModList(id);
  };
  const rank = h.mods.filter((m) => m.enabled && m.mod_id !== STUDIO_LINK_MOD_ID).findIndex((m) => m.mod_id === mod.mod_id);
  const openPage = (workshopId: string) => openWorkshopWindow('workshop', workshopId);
  return (
    <ModInspector
      framed={false}
      paths={h.paths}
      mod={mod}
      mods={h.mods}
      position={rank}
      problems={{}}
      onJumpToMod={(id) => (id === mod.mod_id ? showInList(id) : go(id))}
      onJumpToDependency={(entry) => {
        const found = findInstalledDependencyInMods(entry, h.mods);
        if (found) go(found.mod_id);
        else h.onSearchInBrowser?.(entry.replace(/^\\/, ''));
      }}
      onFixLoadOrder={() => showInList(mod.mod_id)}
      onToggleMod={h.onToggleMod}
      onOpenInBrowser={openPage}
      issues={issues.get(mod.mod_id) ?? []}
      fixContext={{ paths: h.paths, mods: h.mods, onApplyList: h.onApplyList, onOpenMerger: h.onOpenMerger, onGoToHealth: h.onGoToHealth, onOpenInBrowser: openPage, onSearchInBrowser: h.onSearchInBrowser, onNote: h.onNote }}
      catalogEntry={h.catalogById?.get(mod.mod_id)}
      errorStat={h.errorStats?.get(mod.name)}
      loadMs={h.loadTimes?.get(mod.mod_id)}
      gameShare={h.gameShares?.get(mod.mod_id)}
      profileNames={h.profiles.filter((p) => profileMembers(p).includes(mod.mod_id)).map((p) => p.name)}
      activeProfileName={h.activeProfileName ?? undefined}
      note={meta?.notes[mod.mod_id]}
      studioNote={meta?.studio_notes?.[mod.mod_id]}
      nameOf={(id) => h.mods.find((x) => x.mod_id === id)?.name ?? id}
      groups={(meta?.groups ?? []).filter((g) => g.mods.includes(mod.mod_id)).map((g) => g.name)}
      // Its own actions on a right-click (already in a window: no "Open in a window"), then the window's.
      menuItems={() =>
        shaped.shaped[0]
          ? sharedModMenu(t, shaped.shaped[0], shaped.ix, { isFav: shaped.isFav, toggleFav: shaped.toggleFav, onToggle: h.onToggleMod, inWindow: true, noFavorite: isStudioMod(mod.mod_id) })
          : []
      }
    />
  );
};
