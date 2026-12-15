import React from 'react';
import { useTranslation } from 'react-i18next';
import { AppWin } from '../../utils/windows';
import { KIND_ICON, kindName } from './kinds';

/** A window as a small card (taskbar preview, Snap Assist, the switcher): its picture or icon, title and kind. */
export const WinCard: React.FC<{ win: AppWin; compact?: boolean }> = ({ win, compact }) => {
  const { t } = useTranslation();
  const Icon = KIND_ICON[win.kind];
  return (
    <span className="flex flex-col gap-1.5 p-2 min-w-0">
      <span className={`pz-win-thumb relative flex items-center justify-center rounded-md overflow-hidden bg-slate-900 border border-slate-800 ${compact ? 'h-16' : 'h-24'}`}>
        {win.thumb ? <img src={win.thumb} alt="" className="w-full h-full object-cover" draggable={false} /> : <Icon className="pz-win-icon w-7 h-7 opacity-70" aria-hidden="true" />}
        {win.state === 'minimised' && <span className="absolute bottom-1 right-1 px-1 rounded bg-slate-950/85 text-[9px] font-bold text-slate-300">{t('windows.minimised')}</span>}
      </span>
      <span className="flex items-center gap-1.5 min-w-0">
        <Icon className="pz-win-icon w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate text-[11px] font-bold text-slate-200">{win.title}</span>
      </span>
      {!compact && <span className="pz-quiet text-[10px] text-slate-500">{kindName(win.kind)}</span>}
    </span>
  );
};
