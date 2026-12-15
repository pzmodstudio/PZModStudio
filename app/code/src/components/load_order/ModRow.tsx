import React from 'react';
import { AppInstance, CatalogModSummary, HealthIssue, ModErrorStat, ModInfo } from '../../types';
import { StudioPathsUI } from '../settings/SettingsModule';
import { useTranslation } from 'react-i18next';
import { SourceBadge, sourceOf } from '../common/SourceBadge';
import { Tip, TipBody } from '../common/Tip';
import { RowHealthChips } from './RowHealth';
import { RowChips } from './RowChips';
import { RowMoves } from './RowMoves';
import { DownloadBadge } from '../common/DownloadBadge';
import { useUiMode } from '../../hooks/useUiMode';
import { useDeveloper } from '../../hooks/useDeveloper';
import { GROUP_COLORS } from '../../utils/groupPanel';
import { Brain, Check, ListOrdered, MapPin, Package, Star, StickyNote } from 'lucide-react';

export { HEAVY_SHARE } from './RowChips';
export const SLOW_LOAD_MS = 250;
export const SHOWN_SHARE = 1;

export interface ModRowBodyProps {
  paths: StudioPathsUI;
  mod: ModInfo;
  originalIndex: number;
  activeRank?: number;
  mods: ModInfo[];
  isOpenedPackage: boolean;
  isClosedPackage: boolean;
  isBridge: boolean;
  catalogById?: Map<string, CatalogModSummary>;
  errorStats?: Map<string, ModErrorStat>;
  loadTimes?: Map<string, number>;
  gameShares?: Map<string, number>;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  note?: string;
  studioNote?: string;
  groups?: string[];
  groupColors?: Record<string, string>;
  showEveryMod: boolean;
  activeProfile: AppInstance | null;
  profilesByMod: Map<string, string[]>;
  inActiveProfile: Set<string>;
  rowIssues: HealthIssue[];
  isAssigningThis: boolean;
  targetPosInput: string;
  setTargetPosInput: (value: string) => void;
  setAssigningModId: (modId: string | null) => void;
  handleToggleSingleMod: (modId: string) => void;
  showToast: (message: string, ms?: number) => void;
  triggerReorder: (mods: ModInfo[]) => void;
  handleJumpToMod: (modId: string) => void;
  onOpenMerger?: (relativePath: string) => void;
  onGoToHealth?: (issue?: HealthIssue) => void;
  onOpenInBrowser?: (workshopId: string) => void;
  onSearchInBrowser?: (text: string) => void;
  moveToTop: (index: number) => void;
  moveUp: (index: number) => void;
  moveDown: (index: number) => void;
  moveToBottom: (index: number) => void;
  handleAssignPosition: (modId: string, targetPos: number) => void;
}

export const ModRowBody: React.FC<ModRowBodyProps> = ({
  paths, mod, originalIndex, activeRank, mods, isOpenedPackage, isClosedPackage, isBridge, catalogById, errorStats, loadTimes: allLoadTimes,
  gameShares: allGameShares, isFavorite = false, onToggleFavorite, note: ownNote, studioNote: ownStudioNote, groups: allGroups = [], groupColors,
  showEveryMod, activeProfile, profilesByMod, inActiveProfile, rowIssues, isAssigningThis, targetPosInput, setTargetPosInput, setAssigningModId,
  handleToggleSingleMod, showToast, triggerReorder, handleJumpToMod, onOpenMerger, onGoToHealth, onOpenInBrowser, onSearchInBrowser, moveToTop,
  moveUp, moveDown, moveToBottom, handleAssignPosition,
}) => {
  const { t } = useTranslation();
  const simple = useUiMode()[0] === 'simple';
  const dev = useDeveloper();
  const loadTimes = simple ? undefined : allLoadTimes;
  const gameShares = simple ? undefined : allGameShares;
  const note = simple ? undefined : ownNote;
  const studioNote = simple ? undefined : ownStudioNote;
  const groups = simple ? [] : allGroups;
  const entry = catalogById?.get(mod.mod_id);
  const source = sourceOf(mod.mod_id, entry);
  const shownIssues = source.kind === 'compat' ? rowIssues.filter((i) => i.code !== 'shadowed_copy') : rowIssues;
  const indexKnows = shownIssues.some((i) => i.code === 'community_known_issue');
  return (
  <>
    <div title={activeRank ? t('modList.dragTitle') : t('modList.row.offNoPlace')} className={`pz-row-pos w-9 shrink-0 text-right font-mono text-[11px] cursor-grab ${isOpenedPackage ? 'text-amber-400 font-bold' : mod.enabled ? 'text-emerald-400 font-extrabold' : 'text-slate-400 font-medium'}`}>
      {activeRank ? `#${activeRank}` : '—'}
    </div>
    <div className="w-8 shrink-0 flex justify-center">
      <button
        type="button"
        role="switch"
        aria-checked={mod.enabled}
        aria-label={mod.enabled ? t('modList.row.clickDisable') : t('modList.row.clickEnable')}
        disabled={isOpenedPackage}
        onClick={(e) => {
          e.stopPropagation();
          if (!isOpenedPackage) {
            handleToggleSingleMod(mod.mod_id);
          }
        }}
        className={`pz-toggle w-5 h-5 rounded-md flex items-center justify-center transition border ${
          isOpenedPackage
            ? 'cursor-not-allowed opacity-40 bg-slate-900 text-slate-600 border-amber-800/50'
            : 'cursor-pointer'
        } ${
          mod.enabled && !isOpenedPackage
            ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/30 border-emerald-400 font-bold'
            : !isOpenedPackage
            ? 'bg-slate-950 text-slate-700 border-slate-700 hover:border-slate-500'
            : ''
        }`}
        title={isOpenedPackage ? t('modList.row.draftLocked') : mod.enabled ? t('modList.row.clickDisable') : t('modList.row.clickEnable')}
      >
        {mod.enabled && !isOpenedPackage && <Check className="w-3.5 h-3.5 stroke-[3]" />}
      </button>
    </div>

    <div
      className={`w-6 h-6 rounded border flex items-center justify-center shrink-0 ${
        mod.enabled
          ? 'bg-slate-900 border-slate-800'
          : 'bg-slate-950/80 border-slate-900 opacity-60'
      }`}
      title={mod.is_map_mod ? t('modList.row.mapMod') : mod.is_library ? t('modList.row.libraryMod') : t('modList.row.scriptMod')}
    >
      {mod.is_map_mod ? (
        <MapPin className={`w-3.5 h-3.5 ${mod.enabled ? 'text-amber-400' : 'text-amber-700'}`} />
      ) : mod.is_library ? (
        <Package className={`w-3.5 h-3.5 ${mod.enabled ? 'text-purple-400' : 'text-purple-700'}`} />
      ) : (
        <ListOrdered className={`w-3.5 h-3.5 ${mod.enabled ? 'text-cyan-400' : 'text-cyan-700'}`} />
      )}
    </div>

    <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
      <div className="flex items-center gap-1.5 min-w-0 h-5 overflow-hidden">
        <span className={`pz-row-name truncate min-w-[min(5rem,35%)] ${mod.enabled ? 'font-bold text-slate-100' : 'font-medium text-slate-200'}`} title={mod.name}>
          {mod.name}
        </span>
        {onToggleFavorite ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite();
            }}
            aria-pressed={isFavorite}
            title={isFavorite ? t('dialogs.keep.starOn') : t('starred.starOff')}
            aria-label={isFavorite ? t('dialogs.keep.starOn') : t('starred.starOff')}
            className={`shrink-0 cursor-pointer transition ${isFavorite ? 'text-amber-400' : 'text-slate-500 hover:text-amber-300 opacity-0 group-hover:opacity-100 focus:opacity-100'}`}
          >
            <Star className={`w-3 h-3 ${isFavorite ? 'fill-amber-400' : ''}`} aria-hidden="true" />
          </button>
        ) : (
          isFavorite && <Star className="w-3 h-3 shrink-0 text-amber-400 fill-amber-400" aria-label={t('starred.title')} />
        )}
        {note && (
          <Tip className="shrink-0" content={<TipBody title={t('modList.row.noteHead')} tone="sky" action={t('modList.row.noteOpen')}><div className="whitespace-pre-wrap">{note}</div></TipBody>}>
            <span className="pz-row-note flex items-center text-sky-300/90" aria-label={t('modList.row.noteHead')}>
              <StickyNote className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          </Tip>
        )}
        {studioNote && (
          <Tip className="shrink-0" content={<TipBody title={t('brain.studioNote.label')} tone="violet"><div className="whitespace-pre-wrap">{studioNote}</div></TipBody>}>
            <span className="flex items-center text-violet-300/80" aria-label={t('brain.studioNote.label')}>
              <Brain className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          </Tip>
        )}
        {groups.length > 0 && (
          <span
            className="pz-row-chip basis-0 grow min-w-6 max-w-fit"
            style={{ '--pz-row-chip-tint': GROUP_COLORS[groupColors?.[groups[0]] ?? '']?.hex ?? GROUP_COLORS.violet.hex } as React.CSSProperties}
            title={groups.join(', ')}
          >
            <span>{groups[0]}</span>
            {groups.length > 1 && <b className="shrink-0 font-semibold opacity-80">+{groups.length - 1}</b>}
          </span>
        )}
        <DownloadBadge workshopId={mod.workshop_id && mod.workshop_id !== '9999999999' ? mod.workshop_id : null} className="shrink-0" />
      </div>

      <div className="flex items-center gap-1 min-w-0 h-[18px] overflow-hidden empty:hidden">
        {dev && (
          <span className={`pz-row-id truncate shrink-0 max-w-[38%] text-[10px] font-mono ${mod.enabled ? 'text-emerald-500/80' : 'text-slate-400'}`} title={mod.mod_id}>
            {mod.mod_id}
          </span>
        )}
        <RowHealthChips
          paths={paths}
          issues={shownIssues}
          onNote={showToast}
          mods={mods}
          onApplyList={triggerReorder}
          onJumpToMod={handleJumpToMod}
          onOpenMerger={onOpenMerger}
          onGoToHealth={onGoToHealth}
          onOpenInBrowser={onOpenInBrowser}
          onSearchInBrowser={onSearchInBrowser}
        />
        <RowChips
          mod={mod}
          simple={simple}
          errorStat={errorStats?.get(mod.name)}
          indexKnows={indexKnows}
          loadMs={loadTimes?.get(mod.mod_id)}
          gameShare={gameShares?.get(mod.mod_id)}
          showEveryMod={showEveryMod}
          activeProfile={activeProfile}
          usedBy={profilesByMod.get(mod.mod_id) ?? []}
          inActiveProfile={inActiveProfile.has(mod.mod_id)}
          missingShown={shownIssues.some((i) => i.code === 'missing_mod')}
          isClosedPackage={isClosedPackage}
          isOpenedPackage={isOpenedPackage}
          isBridge={isBridge}
        />
        {!simple && !mod.not_installed && source.kind !== 'steam' && <SourceBadge modId={mod.mod_id} entry={entry} row />}
      </div>
    </div>

    <RowMoves
      modId={mod.mod_id}
      originalIndex={originalIndex}
      last={mods.length - 1}
      activeRank={activeRank}
      isAssigningThis={isAssigningThis}
      targetPosInput={targetPosInput}
      setTargetPosInput={setTargetPosInput}
      setAssigningModId={setAssigningModId}
      moveToTop={moveToTop}
      moveUp={moveUp}
      moveDown={moveDown}
      moveToBottom={moveToBottom}
      handleAssignPosition={handleAssignPosition}
    />
  </>
  );
};
