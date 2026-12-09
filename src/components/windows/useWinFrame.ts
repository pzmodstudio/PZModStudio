import '../../theme/devices.css';
import type React from 'react';
import { useLookImage } from '../../hooks/useLookImage';
import { useWinLooks } from '../../services/winLooks';
import { useLookEnv } from '../../theme/useLookEnv';
import { LOOK_KINDS, WinSurface, hasWinLook, imageKey, isInkSurface, lookFor, resolveWinLook, winFrameStyle } from '../../utils/winLook';
import type { AppWin } from '../../utils/windows';

export interface WinFrame {
  surface: WinSurface;
  ink: boolean;
  style: React.CSSProperties;
}

/** How a window draws its look: undefined = no look menu for its kind, null = as the theme. */
export function useWinFrame(win: AppWin): WinFrame | null | undefined {
  const looks = useWinLooks();
  const env = useLookEnv();
  const allowed = LOOK_KINDS.includes(win.kind);
  const { look, own } = lookFor(looks, win.kind, win.target);
  const key = own ? imageKey(win.kind, win.target) : imageKey(win.kind);
  const pic = useLookImage('windows', allowed ? key : null, look.image, look.imageAt);
  if (!allowed) return undefined;
  if (!hasWinLook(look)) return null;
  const r = resolveWinLook(look, env.theme, env.body, env.reduced);
  return { surface: r.surface, ink: isInkSurface(r.surface), style: winFrameStyle(r, pic, env.reduced) as React.CSSProperties };
}
