import React, { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { AppInstance, CatalogModSummary, HealthIssue, ModErrorStat, ModInfo } from '../../types';
import { StudioPathsUI } from '../settings/SettingsModule';
import { KitSource, RowState, modRowAttrs } from '../../theme/stateAttrs';
import { ModRowBody } from './ModRow';

export interface RowActions {
  pick: (e: React.MouseEvent, id: string) => void;
  openWindow: (id: string, name: string) => void;
  dragStart: (id: string) => void;
  dragEnd: () => void;
  dragOver: (e: React.DragEvent<HTMLElement>, id: string) => void;
  drop: (e: React.DragEvent<HTMLElement>, id: string) => void;
  contextMenu: (e: React.MouseEvent, mod: ModInfo, originalIndex: number) => void;
  toggleFavorite: (mod: ModInfo) => void;
  toggleMod: (id: string) => void;
  setAssigning: (id: string | null) => void;
  setTargetPos: (value: string) => void;
  showToast: (message: string, ms?: number) => void;
  reorder: (mods: ModInfo[]) => void;
  jump: (id: string) => void;
  openMerger: (relativePath: string) => void;
  goToHealth: (issue?: HealthIssue) => void;
  openInBrowser: (workshopId: string) => void;
  searchInBrowser: (text: string) => void;
  moveToTop: (index: number) => void;
  moveUp: (index: number) => void;
  moveDown: (index: number) => void;
  moveToBottom: (index: number) => void;
  assign: (modId: string, targetPos: number) => void;
}

export interface RowShared {
  paths: StudioPathsUI;
  showEveryMod: boolean;
  activeProfile: AppInstance | null;
  profilesByMod: Map<string, string[]>;
  inActiveProfile: Set<string>;
  catalogById?: Map<string, CatalogModSummary>;
  errorStats?: Map<string, ModErrorStat>;
  loadTimes?: Map<string, number>;
  gameShares?: Map<string, number>;
  groupColors?: Record<string, string>;
  hasMerger: boolean;
  hasHealth: boolean;
  hasBrowser: boolean;
  hasSearch: boolean;
}

export interface ModListRowProps {
  mod: ModInfo;
  inGroup?: string;
  originalIndex: number;
  activeRank?: number;
  modCount: number;
  mods: ModInfo[];
  rowIssues: HealthIssue[];
  frameClass: string;
  rowState: RowState;
  kitSource: KitSource;
  groupColor: string | null;
  loadMs?: number;
  errorCount?: number;
  selected: boolean;
  picked: boolean;
  hidden: boolean;
  dragging: boolean;
  dropEdge: boolean | null;
  assigning: boolean;
  assignInput: string;
  favorite: boolean;
  canFavorite: boolean;
  isOpenedPackage: boolean;
  isClosedPackage: boolean;
  isBridge: boolean;
  note?: string;
  studioNote?: string;
  groups?: string[];
  shared: RowShared;
  actions: RowActions;
}

const dropShadow = (edge: boolean | null): string => (edge === false ? 'shadow-[inset_0_2px_0_0_#34d399]' : edge === true ? 'shadow-[inset_0_-2px_0_0_#34d399]' : '');

const ModListRowView: React.FC<ModListRowProps> = ({
  mod, inGroup, originalIndex, activeRank, modCount, mods, rowIssues, frameClass, rowState, kitSource, groupColor, loadMs, errorCount, selected, picked, hidden,
  dragging, dropEdge, assigning, assignInput, favorite, canFavorite, isOpenedPackage, isClosedPackage, isBridge, note, studioNote, groups, shared, actions,
}) => {
  const { t } = useTranslation();
  const id = mod.mod_id;
  const kitAttrs = modRowAttrs({ id, on: mod.enabled, state: rowState, selected: selected || picked, hidden, source: kitSource, favorite, groupColor, loadMs, errors: errorCount });
  const shownGroups = useMemo(() => (groups ?? []).filter((g) => g !== inGroup), [groups, inGroup]);
  const dim = dragging ? 'opacity-40' : hidden ? 'opacity-50 border-dashed' : '';
  return (
    <div
      {...kitAttrs}
      data-goto={`mod:${id}`}
      draggable={!assigning}
      onDragStart={(e) => {
        actions.dragStart(id);
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', id);
      }}
      onDragEnd={actions.dragEnd}
      onDragOver={(e) => actions.dragOver(e, id)}
      onDrop={(e) => actions.drop(e, id)}
      onMouseDown={(e) => {
        if (e.shiftKey) e.preventDefault();
      }}
      onClick={(e) => actions.pick(e, id)}
      onDoubleClick={(e) => !(e.target as Element).closest('button, input, a') && actions.openWindow(id, mod.name)}
      title={hidden ? t('modList.hide.rowTitle') : undefined}
      onContextMenu={(e) => actions.contextMenu(e, mod, originalIndex)}
      className={`pz-row group flex gap-2 px-2 py-1.5 min-h-[50px] items-center text-xs cursor-pointer transition border border-l-4 ${picked ? 'ring-1 ring-good/70 bg-good-950/40' : ''} ${frameClass} ${dim} ${dropShadow(dropEdge)}`}
    >
      <ModRowBody
        paths={shared.paths}
        mod={mod}
        originalIndex={originalIndex}
        modCount={modCount}
        activeRank={activeRank}
        mods={mods}
        isOpenedPackage={isOpenedPackage}
        isClosedPackage={isClosedPackage}
        isBridge={isBridge}
        catalogById={shared.catalogById}
        errorStats={shared.errorStats}
        loadTimes={shared.loadTimes}
        gameShares={shared.gameShares}
        isFavorite={favorite}
        onToggleFavorite={canFavorite ? () => actions.toggleFavorite(mod) : undefined}
        note={note}
        studioNote={studioNote}
        groups={shownGroups}
        groupColors={shared.groupColors}
        showEveryMod={shared.showEveryMod}
        activeProfile={shared.activeProfile}
        profilesByMod={shared.profilesByMod}
        inActiveProfile={shared.inActiveProfile}
        rowIssues={rowIssues}
        isAssigningThis={assigning}
        targetPosInput={assignInput}
        setTargetPosInput={actions.setTargetPos}
        setAssigningModId={actions.setAssigning}
        handleToggleSingleMod={actions.toggleMod}
        showToast={actions.showToast}
        triggerReorder={actions.reorder}
        handleJumpToMod={actions.jump}
        onOpenMerger={shared.hasMerger ? actions.openMerger : undefined}
        onGoToHealth={shared.hasHealth ? actions.goToHealth : undefined}
        onOpenInBrowser={shared.hasBrowser ? actions.openInBrowser : undefined}
        onSearchInBrowser={shared.hasSearch ? actions.searchInBrowser : undefined}
        moveToTop={actions.moveToTop}
        moveUp={actions.moveUp}
        moveDown={actions.moveDown}
        moveToBottom={actions.moveToBottom}
        handleAssignPosition={actions.assign}
      />
    </div>
  );
};

export const ModListRow = memo(ModListRowView);
