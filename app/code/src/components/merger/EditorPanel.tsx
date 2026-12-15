import React from 'react';
import { isOnPurpose, needsChoice } from '../../utils/publishPlan';
import Editor from '@monaco-editor/react';
import '../../monacoSetup';
import { VfsConflict } from '../../types';
import { Check, Code2, Info, RotateCcw, Undo2, Unlock } from 'lucide-react';
import i18next from 'i18next';

/** One thing the game could read for this file: the merge, one mod's copy, vanilla. */
export type Choice = { key: string; label: string; help: string; content: string };

export interface EditorPanelProps {
  /** The panel's share of the height, in percent; the rest is the code panels above. */
  topHeightPercent: number;
  currentConflict: VfsConflict;
  isCurrentlyPackaged: boolean;
  fileChoices: Choice[];
  /** The choice the editor shows right now, or 'custom'. */
  activeChoice: string;
  chooseForFile: (choice: Choice) => void;
  /** Read only: the package is packaged and this is not a mod's own file. */
  editorLocked: boolean;
  isManuallyEdited: boolean;
  setIsUnpackageModalOpen: (open: boolean) => void;
  isCleaning: boolean;
  handleResetToAutoMerge: () => void;
  isCurrentConflictAstApplied: boolean;
  handleUnmergeSingleConflict: () => void;
  isCurrentConflictUnmerged: boolean;
  handleSaveSingleConflict: () => void;
  isCurrentConflictSaved: boolean;
  editorContent: string;
  setEditorContent: (content: string) => void;
  setIsManuallyEdited: (edited: boolean) => void;
}

/**
 * The bottom half of the Merger: what the game should read for this file (the choices), the
 * state of the draft, the Restore / Unmerge / Save buttons, and the Monaco editor itself.
 */
export const EditorPanel: React.FC<EditorPanelProps> = ({
  topHeightPercent,
  currentConflict,
  isCurrentlyPackaged,
  fileChoices,
  activeChoice,
  chooseForFile,
  editorLocked,
  isManuallyEdited,
  setIsUnpackageModalOpen,
  isCleaning,
  handleResetToAutoMerge,
  isCurrentConflictAstApplied,
  handleUnmergeSingleConflict,
  isCurrentConflictUnmerged,
  handleSaveSingleConflict,
  isCurrentConflictSaved,
  editorContent,
  setEditorContent,
  setIsManuallyEdited,
}) => (
  <>
  {/* Bottom Panel: Interactive Monaco Editor */}
  <div
    style={{ height: `${100 - topHeightPercent}%` }}
    className="pz-code flex flex-col bg-slate-950 p-3 min-h-0 overflow-hidden"
  >
    {/* A patch replacing its base mod's file on purpose: the game uses its copy, as its author
        meant. Something to know: no choices, no buttons, the copy shown read-only. */}
    {isOnPurpose(currentConflict) && (
      <div className="pz-body pz-card mb-2 shrink-0 flex items-start gap-2 border border-slate-700 bg-slate-900/70 px-3 py-2 text-[11px] text-slate-200 leading-relaxed">
        <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" />
        <span>
          {i18next.t('merger.editor.onPurpose', {
            winner: currentConflict.competing_mods[currentConflict.competing_mods.length - 1]?.mod_name ?? '',
            others: currentConflict.competing_mods.slice(0, -1).map((m) => m.mod_name).join(', '),
          })}
        </span>
      </div>
    )}
    {/* A file only one mod ships (opened to patch its own bug) has nothing to choose between:
        it is edited and saved, or left as it is. */}
    {!isCurrentlyPackaged && !isOnPurpose(currentConflict) && fileChoices.length > 1 && currentConflict.competing_mods.length > 1 && needsChoice(currentConflict) && (
      <div className="pz-card mb-2 shrink-0 border border-amber-700/60 bg-amber-950/30 px-3 py-2 text-[11px] text-amber-100 leading-relaxed">
        {i18next.t('merger.editor.askFirst', { mods: currentConflict.competing_mods.map((m) => m.mod_name).join(' / ') })}
      </div>
    )}
    {!isCurrentlyPackaged && !isOnPurpose(currentConflict) && fileChoices.length > 1 && currentConflict.competing_mods.length > 1 && (
    <div className="flex flex-wrap items-center gap-2 mb-2 shrink-0" role="group" data-menu-subject="choice" aria-label={i18next.t('merger.editor.whatToRead')}>
      <span className="pz-quiet text-[11px] text-slate-400 mr-1">{i18next.t('merger.editor.whatToRead')}</span>
      {fileChoices.map((choice) => {
        const active = activeChoice === choice.key;
        return (
          <button data-tone="neutral"
            key={choice.key}
            type="button"
            onClick={() => chooseForFile(choice)}
            aria-pressed={active}
            title={choice.help}
            className={`pz-btn px-2.5 py-1 text-[11px] font-bold border transition cursor-pointer ${
              active
                ? 'bg-emerald-900/60 text-emerald-200 border-emerald-700'
                : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
            }`}
          >
            {choice.label}
          </button>
        );
      })}
      {activeChoice === 'custom' && (
        <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold border bg-amber-950/60 text-amber-300 border-amber-800">
          {i18next.t('merger.editor.yourOwnEdit')}
        </span>
      )}
    </div>
    )}
    <div className="flex items-center justify-between mb-2 shrink-0">
    <div className="flex items-center gap-2">
      <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
        <Code2 className="w-4 h-4 text-emerald-400" />
        <span>{i18next.t('merger.editor.result')}</span>
      </span>
      {isOnPurpose(currentConflict) ? null : editorLocked ? (
        <span className="px-2 py-0.5 text-[10px] rounded bg-emerald-950 text-emerald-300 border border-emerald-800/80 font-mono font-bold">
          {i18next.t('merger.editor.published')}
        </span>
      ) : isCurrentlyPackaged ? (
        <span
          className="px-2 py-0.5 text-[10px] rounded bg-amber-950 text-amber-300 border border-amber-800/80 font-mono"
          title={i18next.t('merger.editor.patchTitle')}
        >
          {isManuallyEdited ? i18next.t('merger.editor.editedInPlace') : i18next.t('merger.editor.patchInPlace')}
        </span>
      ) : (
        <span className="px-2 py-0.5 text-[10px] rounded bg-amber-950 text-amber-300 border border-amber-800/80 font-mono">
          {isManuallyEdited ? i18next.t('merger.editor.edited') : i18next.t('merger.editor.draft')}
        </span>
      )}
    </div>

    <div className="flex items-center gap-2">
      {isOnPurpose(currentConflict) ? null : editorLocked ? (
        <button data-tone="neutral"
          onClick={() => setIsUnpackageModalOpen(true)}
          disabled={isCleaning}
          className="pz-btn flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-950 hover:bg-amber-900 text-amber-300 text-xs font-bold border border-amber-700/60 shadow transition cursor-pointer"
          title={i18next.t('merger.editor.unpackTitle')}
        >
          <Unlock className="w-3.5 h-3.5 text-amber-400" />
          <span>{isCleaning ? i18next.t('merger.editor.opening') : i18next.t('merger.editor.unmergeOpen')}</span>
        </button>
      ) : (
        <>
          <button data-tone="neutral"
            onClick={handleResetToAutoMerge}
            disabled={isCurrentConflictAstApplied}
            className={`pz-btn flex items-center gap-1 px-3 py-1.5 border text-xs font-semibold transition ${
              isCurrentConflictAstApplied
                ? 'bg-slate-900 border-slate-800 text-slate-600 cursor-not-allowed opacity-50'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700 cursor-pointer'
            }`}
            title={isCurrentConflictAstApplied ? i18next.t('merger.editor.astAppliedTitle') : i18next.t('merger.editor.restoreAstTitle')}
          >
            <RotateCcw className={`w-3.5 h-3.5 ${isCurrentConflictAstApplied ? 'text-slate-600' : 'text-cyan-400'}`} />
            <span>{i18next.t('merger.editor.restoreAst')}</span>
          </button>

          <button data-tone="neutral"
            onClick={handleUnmergeSingleConflict}
            disabled={isCurrentConflictUnmerged}
            className={`pz-btn flex items-center gap-1 px-3 py-1.5 border text-xs font-semibold transition ${
              isCurrentConflictUnmerged
                ? 'bg-slate-900 border-slate-800 text-slate-600 cursor-not-allowed opacity-50'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700 cursor-pointer'
            }`}
            title={isCurrentConflictUnmerged ? i18next.t('merger.editor.unmergedTitle') : i18next.t('merger.editor.unmergeTitle')}
          >
            <Undo2 className={`w-3.5 h-3.5 ${isCurrentConflictUnmerged ? 'text-slate-600' : 'text-amber-400'}`} />
            <span>{i18next.t('merger.editor.unmergeFile')}</span>
          </button>

          <button data-tone="good"
            onClick={handleSaveSingleConflict}
            disabled={isCurrentConflictSaved}
            className={`pz-btn flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold transition ${
              isCurrentConflictSaved
                ? 'bg-slate-900 border border-slate-800 text-slate-600 cursor-not-allowed opacity-50'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow cursor-pointer'
            }`}
            title={isCurrentConflictSaved ? i18next.t('merger.editor.savedTitle') : i18next.t('merger.editor.saveTitle')}
          >
            <Check className={`w-3.5 h-3.5 ${isCurrentConflictSaved ? 'text-slate-600' : 'text-white'}`} />
            <span>{isCurrentConflictSaved ? i18next.t('merger.editor.saved') : i18next.t('merger.editor.save')}</span>
          </button>
        </>
      )}
    </div>
    </div>

    <div className="flex-1 border border-slate-800 rounded-lg overflow-hidden relative">
    <Editor
      height="100%"
      language={currentConflict.file_type === 'LUA' ? 'lua' : currentConflict.file_type === 'TRANSLATION' ? 'json' : 'plaintext'}
      path={currentConflict.id}
      theme="vs-dark"
      value={editorContent}
      onChange={(val) => {
        if (!editorLocked && !isOnPurpose(currentConflict)) {
          setEditorContent(val || '');
          setIsManuallyEdited(true);
        }
      }}
      options={{
        minimap: { enabled: false },
        fontSize: 12,
        fontFamily: 'Consolas, Monaco, monospace',
        scrollBeyondLastLine: false,
        smoothScrolling: true,
        tabSize: 4,
        wordWrap: 'on',
        readOnly: editorLocked || isOnPurpose(currentConflict),
      }}
    />
    </div>
  </div>
  </>
);
