import { localStore } from './localStore';
import { TauriService } from './tauri';
import { WIN_LOOKS_KEY, WinLook, WinLooks, isDefaultWinLooks, parseWinLooks, setKindLook, setOwnLook } from '../utils/winLook';
import type { WinKind } from '../utils/windows';

/** The windows' looks, kept on this PC (per kind, and for single windows). */
const store = localStore<WinLooks>(WIN_LOOKS_KEY, parseWinLooks, isDefaultWinLooks);
export const useWinLooks = store.use;
export const getWinLooks = store.get;

export const saveKindLook = (kind: WinKind, look: WinLook) => store.set(setKindLook(store.get(), kind, look));

export const saveOwnLook = (kind: WinKind, target: string, look: WinLook | null) => {
  const { looks, dropped } = setOwnLook(store.get(), kind, target, look);
  store.set(looks);
  for (const key of dropped) void TauriService.lookImageClear('windows', key);
};

