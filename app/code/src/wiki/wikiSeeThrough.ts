import type { HelpRect } from '../components/common/helpWindowState';

export const coversTarget = (win: HelpRect, target: HelpRect | null, dragging = false): boolean => {
  if (!target || dragging) return false;
  return win.x < target.x + target.w && target.x < win.x + win.w && win.y < target.y + target.h && target.y < win.y + win.h;
};
