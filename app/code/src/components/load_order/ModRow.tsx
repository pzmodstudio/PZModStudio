import React from 'react';
import { AppInstance, CatalogModSummary, HealthIssue, ModErrorStat, ModInfo } from '../../types';
import { StudioPathsUI } from '../settings/SettingsModule';
import { useTranslation } from 'react-i18next';
import { SourceBadge, sourceOf } from '../common/SourceBadge';
import { Tip, TipBody } from '../common/Tip';
import { RowHealthChips } from './RowHealth';
import { RowChips } from './RowChips';
import { DownloadBadge } from '../common/DownloadBadge';
import { useUiMode } from '../../hooks/useUiMode';
import { useDeveloper } from '../../hooks/useDeveloper';
import { GROUP_COLORS } from '../../utils/groupPanel';
import { ArrowDown, ArrowUp, Brain, Check, ChevronsDown, ChevronsUp, Hash, ListOrdered, MapPin, Package, Star, StickyNote } from 'lucide-react';

export { HEAVY_SHARE } from './RowChips';
export const SLOW_LOAD_MS = 250;

export interface ModRowBodyProps {
  paths: StudioPathsUI;
  mod: ModInfo;
  originalIndex: number;
  modCount: number;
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
  paths, mod, originalIndex, modCount, activeRank, mods, isOpenedPackage, isClosedPackage, isBridge, catalogById, errorStats, loadTimes: allLoadTimes,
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
    <div title={activeRank ? t('modList.dragTitle') : t('modList.row.offNoPlace')} className={`pz-row-pos w-9 shrink-0 text-right font-mono text-[11px] cursor-grab ${isOpenedPackage ? 'text-warn font-bold' : mod.enabled ? 'text-good font-extrabold' : 'text-ink-4 font-medium'}`}>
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
            ? 'cursor-not-allowed opacity-40 bg-surface-base text-ink-6 border-warn-800/50'
            : 'cursor-pointer'
        } ${
          mod.enabled && !isOpenedPackage
            ? 'bg-good-500 text-slate-950 shadow-md shadow-emerald-500/30 border-good font-bold'
            : !isOpenedPackage
            ? 'bg-surface-deep text-ink-7 border-line-strong hover:border-line-top'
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
          ? 'bg-surface-base border-line-soft'
          : 'bg-surface-deep/80 border-line-faint opacity-60'
      }`}
      title={mod.is_map_mod ? t('modList.row.mapMod') : mod.is_library ? t('modList.row.libraryMod') : t('modList.row.scriptMod')}
    >
      {mod.is_map_mod ? (
        <MapPin className={`w-3.5 h-3.5 ${mod.enabled ? 'text-warn' : 'text-warn-700'}`} />
      ) : mod.is_library ? (
        <Package className={`w-3.5 h-3.5 ${mod.enabled ? 'text-purple-400' : 'text-purple-700'}`} />
      ) : (
        <ListOrdered className={`w-3.5 h-3.5 ${mod.enabled ? 'text-cyan-400' : 'text-cyan-700'}`} />
      )}
    </div>

    <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
      <div className="flex items-center gap-1.5 min-w-0 h-5 overflow-hidden">
        <span className={`pz-row-name truncate min-w-[min(5rem,35%)] ${mod.enabled ? 'font-bold text-ink-1' : 'font-medium text-ink-2'}`} title={mod.name}>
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
            className={`shrink-0 cursor-pointer transition ${isFavorite ? 'text-warn' : 'text-ink-5 hover:text-warn-300 opacity-0 group-hover:opacity-100 focus:opacity-100'}`}
          >
            <Star className={`w-3 h-3 ${isFavorite ? 'fill-amber-400' : ''}`} aria-hidden="true" />
          </button>
        ) : (
          isFavorite && <Star className="w-3 h-3 shrink-0 text-warn fill-amber-400" aria-label={t('starred.title')} />
        )}
        {note && (
          <Tip className="shrink-0" content={<TipBody title={t('modList.row.noteHead')} tone="sky" action={t('modList.row.noteOpen')}><div className="whitespace-pre-wrap">{note}</div></TipBody>}>
            <span className="pz-row-note flex items-center text-info-300/90" aria-label={t('modList.row.noteHead')}>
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
            data-chip="group"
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
          <span className={`pz-row-id truncate shrink-0 max-w-[38%] text-[10px] font-mono ${mod.enabled ? 'text-good-500/80' : 'text-ink-4'}`} title={mod.mod_id}>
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
      last={modCount - 1}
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

interface RowMovesProps {
  modId: string;
  originalIndex: number;
  last: number;
  activeRank?: number;
  isAssigningThis: boolean;
  targetPosInput: string;
  setTargetPosInput: (value: string) => void;
  setAssigningModId: (modId: string | null) => void;
  moveToTop: (index: number) => void;
  moveUp: (index: number) => void;
  moveDown: (index: number) => void;
  moveToBottom: (index: number) => void;
  handleAssignPosition: (modId: string, targetPos: number) => void;
}

const RowMoves: React.FC<RowMovesProps> = ({ modId, originalIndex, last, activeRank, isAssigningThis, targetPosInput, setTargetPosInput, setAssigningModId, moveToTop, moveUp, moveDown, moveToBottom, handleAssignPosition }) => {
  const { t } = useTranslation();
  return (
    <div className="shrink-0 flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
      {isAssigningThis ? (
        <div className="flex items-center gap-1 bg-surface-deep p-1 rounded border border-good-500">
          <input
            type="number"
            placeholder="#"
            aria-label={t('modList.row.assignPosition')}
            title={t('modList.row.assignPosition')}
            value={targetPosInput}
            onChange={(e) => setTargetPosInput(e.target.value)}
            className="pz-input w-12 bg-surface-base border border-line-strong px-1 py-0.5 text-xs text-good-300 font-mono text-center rounded"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                handleAssignPosition(modId, parseInt(targetPosInput) || 1);
              }
            }}
          />
          <button data-tone="go"
            onClick={() => handleAssignPosition(modId, parseInt(targetPosInput) || 1)}
            className="pz-btn pz-btn-primary px-1.5 py-0.5 bg-good-600 text-white rounded text-[10px] font-bold"
          >
            {t('modList.go')}
          </button>
        </div>
      ) : (
        <button data-tone="neutral"
          onClick={() => {
            setAssigningModId(modId);
            setTargetPosInput(activeRank ? String(activeRank) : '');
          }}
          className="pz-btn pz-btn-icon p-1 rounded bg-surface-up hover:bg-surface-hi text-ink-3 border border-line-strong transition cursor-pointer"
          title={t('modList.row.assignPosition')}
          aria-label={t('modList.row.assignPosition')}
        >
          <Hash className="w-3.5 h-3.5 text-good" />
        </button>
      )}

      <div className="grid grid-cols-2 gap-0.5">
        <button data-tone="neutral"
          onClick={() => moveToTop(originalIndex)}
          disabled={originalIndex === 0}
          className="pz-btn pz-btn-icon p-1 rounded bg-surface-up hover:bg-surface-hi disabled:opacity-30 text-ink-3 transition cursor-pointer"
          title={t('modList.row.toTop')}
        >
          <ChevronsUp className="w-3.5 h-3.5 text-good" />
        </button>
        <button data-tone="neutral"
          onClick={() => moveUp(originalIndex)}
          disabled={originalIndex === 0}
          className="pz-btn pz-btn-icon p-1 rounded bg-surface-up hover:bg-surface-hi disabled:opacity-30 text-ink-3 transition cursor-pointer"
          title={t('modList.row.up')}
        >
          <ArrowUp className="w-3.5 h-3.5" />
        </button>
        <button data-tone="neutral"
          onClick={() => moveToBottom(originalIndex)}
          disabled={originalIndex === last}
          className="pz-btn pz-btn-icon p-1 rounded bg-surface-up hover:bg-surface-hi disabled:opacity-30 text-ink-3 transition cursor-pointer"
          title={t('modList.row.toBottom')}
        >
          <ChevronsDown className="w-3.5 h-3.5 text-warn" />
        </button>
        <button data-tone="neutral"
          onClick={() => moveDown(originalIndex)}
          disabled={originalIndex === last}
          className="pz-btn pz-btn-icon p-1 rounded bg-surface-up hover:bg-surface-hi disabled:opacity-30 text-ink-3 transition cursor-pointer"
          title={t('modList.row.down')}
        >
          <ArrowDown className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
