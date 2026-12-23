import { FolderOpen } from 'lucide-react';
import { TauriService } from '../../../services/tauri';
import type { StudioPathsUI } from '../../settings/SettingsModule';
import type { GoTo } from './common';
import React from 'react';
import { useTranslation } from 'react-i18next';

const Bubble: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="w-9 h-9 shrink-0 rounded-full grid place-items-center text-[12px] font-extrabold bg-amber-500 text-[#3a2a05] shadow-[inset_0_-3px_6px_rgba(80,50,0,.35),0_3px_8px_rgba(0,0,0,.3)]">
    {children}
  </span>
);

export const AccountsWidget: React.FC<{ steam: boolean | null; paths: StudioPathsUI; count: number; go: GoTo | null }> = ({ steam, paths, count, go }) => {
  const { t } = useTranslation();
  return (
    <div className="hub-flow">
      <div className="hub-row">
        <Bubble>S</Bubble>
        <span className="flex flex-col min-w-0">
          <span>Steam</span>
          {steam === false && <span className="pz-quiet text-[11px] text-slate-400">{t('hub.accounts.steamHow')}</span>}
        </span>
        <span className={`hub-r text-xs font-bold ${steam ? 'text-emerald-300' : steam === false ? 'text-amber-300' : 'text-slate-400'}`}>
          {steam === null ? t('hub.accounts.checking') : steam ? t('hub.accounts.steamOn') : t('hub.accounts.steamOff')}
        </span>
      </div>
      <div className="hub-row flex-wrap">
        <span>{t('hub.accounts.items', { n: count })}</span>
        <div className="ml-auto flex items-center gap-2">
          {go && <button type="button" className="hub-link text-xs" onClick={() => go('BROWSE')}>{t('nav.browse')}</button>}
          {paths.workshop_dir && (
            <button type="button" className="cursor-pointer p-1" aria-label={t('disk.openFolder')} title={paths.workshop_dir} onClick={() => void TauriService.openModFolder(paths, paths.workshop_dir)}>
              <FolderOpen className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
