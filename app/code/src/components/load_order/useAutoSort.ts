import { useState } from 'react';
import type { ModInfo, SortResult } from '../../types';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { TauriService } from '../../services/tauri';
import { sortOutcome } from './autoSort';

interface AutoSortInput {
  paths: StudioPathsUI;
  mods: ModInfo[];
  simple: boolean;
  triggerReorder: (newOrder: ModInfo[]) => void;
}

export const useAutoSort = ({ paths, mods, simple, triggerReorder }: AutoSortInput) => {
  const [sorting, setSorting] = useState(false);
  const [showAutoSortNotice, setShowAutoSortNotice] = useState<boolean>(false);
  const [dontShowNoticeChecked, setDontShowNoticeChecked] = useState<boolean>(false);
  const [orderBeforeSort, setOrderBeforeSort] = useState<ModInfo[] | null>(null);
  const [lastSortMoved, setLastSortMoved] = useState<number>(0);
  const [lastSortReasons, setLastSortReasons] = useState<NonNullable<SortResult['reasons']>>([]);
  const handleAutoSortDependencies = async () => {
    let result;
    setSorting(true);
    try {
      result = await TauriService.sortLoadOrder(paths, mods.map((m) => m.mod_id));
    } catch {
      return;
    } finally {
      setSorting(false);
    }
    const outcome = sortOutcome(mods, result, simple);
    if (!outcome) return;
    setLastSortMoved(outcome.moved);
    setLastSortReasons(outcome.reasons);
    if (result.moved.length > 0) {
      setOrderBeforeSort(mods);
      triggerReorder(outcome.sorted);
    }
    const isSilenced = localStorage.getItem('pz_hide_autosort_notice') === 'true';
    if (!isSilenced) {
      setShowAutoSortNotice(true);
    }
  };

  const handleUndoSort = () => {
    if (orderBeforeSort) {
      triggerReorder(orderBeforeSort);
      setOrderBeforeSort(null);
    }
  };

  return {
    sorting, showAutoSortNotice, setShowAutoSortNotice, dontShowNoticeChecked, setDontShowNoticeChecked,
    orderBeforeSort, lastSortMoved, lastSortReasons, handleAutoSortDependencies, handleUndoSort,
  };
};
