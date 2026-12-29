import React, { useCallback, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Folds, isFolded, parseFolds, toggleFold } from '../../utils/foldGroups';

export const useFolds = (storageKey: string) => {
  const [folds, setFolds] = useState<Folds>(() => {
    try {
      return parseFolds(localStorage.getItem(storageKey));
    } catch {
      return {};
    }
  });
  const toggle = useCallback(
    (id: string, byDefault: boolean) =>
      setFolds((prev) => {
        const next = toggleFold(prev, id, byDefault);
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          return next;
        }
        return next;
      }),
    [storageKey],
  );
  const reveal = useCallback((id: string) => setFolds(prev => ({ ...prev, [id]: false })), []);
  return { reveal, folded: (id: string, byDefault: boolean) => isFolded(folds, id, byDefault), toggle };
};

interface FoldGroupProps {
  title: React.ReactNode;
  count: number;
  names?: string[];
  folded: boolean;
  onToggle: () => void;
  className?: string;
  children: React.ReactNode;
}

export const FoldGroup: React.FC<FoldGroupProps> = ({ title, count, names = [], folded, onToggle, className = '', children }) => (
  <div data-object="fold-group" data-folded={folded ? 'true' : 'false'} className={`flex flex-col gap-2 ${className}`}>
    <button type="button" onClick={onToggle} aria-expanded={!folded} className="pz-fold-head flex items-start gap-2 text-left px-3 py-1.5 rounded-lg border border-slate-700/70 hover:bg-white/5 cursor-pointer">
      {folded ? <ChevronRight className="w-4 h-4 mt-0.5 shrink-0 text-slate-400" aria-hidden="true" /> : <ChevronDown className="w-4 h-4 mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />}
      <span className="flex flex-col min-w-0">
        <span className="text-[12.5px] font-bold text-slate-100">
          {title} <span className="font-mono font-normal text-slate-400">({count})</span>
        </span>
        {folded && names.length > 0 && <span className="pz-quiet text-[11px] text-slate-400 truncate">{names.join(', ')}</span>}
      </span>
    </button>
    {!folded && children}
  </div>
);
