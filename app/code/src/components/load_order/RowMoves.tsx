import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, ChevronsDown, ChevronsUp, Hash } from 'lucide-react';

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

export const RowMoves: React.FC<RowMovesProps> = ({ modId, originalIndex, last, activeRank, isAssigningThis, targetPosInput, setTargetPosInput, setAssigningModId, moveToTop, moveUp, moveDown, moveToBottom, handleAssignPosition }) => {
  const { t } = useTranslation();
  return (
    <div className="shrink-0 flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
      {isAssigningThis ? (
        <div className="flex items-center gap-1 bg-slate-950 p-1 rounded border border-emerald-500">
          <input
            type="number"
            placeholder="#"
            aria-label={t('modList.row.assignPosition')}
            title={t('modList.row.assignPosition')}
            value={targetPosInput}
            onChange={(e) => setTargetPosInput(e.target.value)}
            className="pz-input w-12 bg-slate-900 border border-slate-700 px-1 py-0.5 text-xs text-emerald-300 font-mono text-center rounded"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                handleAssignPosition(modId, parseInt(targetPosInput) || 1);
              }
            }}
          />
          <button data-tone="go"
            onClick={() => handleAssignPosition(modId, parseInt(targetPosInput) || 1)}
            className="pz-btn pz-btn-primary px-1.5 py-0.5 bg-emerald-600 text-white rounded text-[10px] font-bold"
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
          className="pz-btn pz-btn-icon p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition cursor-pointer"
          title={t('modList.row.assignPosition')}
          aria-label={t('modList.row.assignPosition')}
        >
          <Hash className="w-3.5 h-3.5 text-emerald-400" />
        </button>
      )}

      <div className="grid grid-cols-2 gap-0.5">
        <button data-tone="neutral"
          onClick={() => moveToTop(originalIndex)}
          disabled={originalIndex === 0}
          className="pz-btn pz-btn-icon p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300 transition cursor-pointer"
          title={t('modList.row.toTop')}
        >
          <ChevronsUp className="w-3.5 h-3.5 text-emerald-400" />
        </button>
        <button data-tone="neutral"
          onClick={() => moveUp(originalIndex)}
          disabled={originalIndex === 0}
          className="pz-btn pz-btn-icon p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300 transition cursor-pointer"
          title={t('modList.row.up')}
        >
          <ArrowUp className="w-3.5 h-3.5" />
        </button>
        <button data-tone="neutral"
          onClick={() => moveToBottom(originalIndex)}
          disabled={originalIndex === last}
          className="pz-btn pz-btn-icon p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300 transition cursor-pointer"
          title={t('modList.row.toBottom')}
        >
          <ChevronsDown className="w-3.5 h-3.5 text-amber-400" />
        </button>
        <button data-tone="neutral"
          onClick={() => moveDown(originalIndex)}
          disabled={originalIndex === last}
          className="pz-btn pz-btn-icon p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300 transition cursor-pointer"
          title={t('modList.row.down')}
        >
          <ArrowDown className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
