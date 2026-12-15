import React from 'react';
import { useTranslation } from 'react-i18next';
import { FolderOpen, KeyRound, MapPin } from 'lucide-react';
import { StudioPathsUI } from '../settings/SettingsModule';
import { TauriService } from '../../services/tauri';
import { formatBytes } from '../browse/common';
import { MpSecondPlan } from '../../types';

/** Places that are player 2's: shown only with the developer option. */
const PLAYER2 = new Set(['second', 'second_mods']);

/** Who signs in as what in the test, and where the password and the login files are. */
export const MpAdminNote: React.FC<{ plan: MpSecondPlan | null; developer: boolean }> = ({ plan, developer }) => {
  const { t } = useTranslation();
  return (
    <div className="pz-body pz-panel pz-surface-glass p-3 flex flex-col gap-1 text-[11px] text-slate-300">
      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
        <KeyRound className="w-4 h-4 text-amber-300" aria-hidden="true" /> {t('servers.mpTest.admin.title')}
      </div>
      <div>{plan?.admin_password_kept ? t('servers.mpTest.admin.p1') : t('servers.mpTest.admin.p1None')}</div>
      <div className="text-slate-400">{t('servers.mpTest.admin.password')}</div>
      {developer && <div className="text-slate-400">{t('servers.mpTest.admin.p2')}</div>}
      <div className="text-slate-400">{t('servers.mpTest.admin.loginFile')}</div>
    </div>
  );
};

/** Every place the test uses, with its size and its folder one click away. */
export const MpPlaces: React.FC<{ paths: StudioPathsUI; server: string; plan: MpSecondPlan | null; developer: boolean }> = ({ paths, server, plan, developer }) => {
  const { t } = useTranslation();
  if (!plan) return null;
  const rows = plan.places.filter((p) => developer || !PLAYER2.has(p.key));
  return (
    <div className="pz-body pz-panel pz-surface-glass p-3 flex flex-col gap-1 text-[11px] text-slate-300">
      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
        <MapPin className="w-4 h-4 text-sky-300" aria-hidden="true" /> {t('servers.mpTest.places.title')}
      </div>
      {rows.map((p) => (
        <div key={p.key} className="flex items-center gap-2 py-0.5">
          <div className="flex-1 min-w-0">
            <div className="text-slate-200">{t(`servers.mpTest.places.${p.key}`)}</div>
            <div className="font-mono text-[10px] text-slate-500 truncate" title={p.path}>{p.path}</div>
          </div>
          <span className="shrink-0 font-mono text-slate-300">
            {!p.exists ? t('servers.mpTest.places.notYet') : p.key === 'second_mods' ? t('servers.mpTest.places.modsLine', { size: formatBytes(p.bytes) || '0 B', copies: p.copies, links: p.links }) : formatBytes(p.bytes) || '0 B'}
          </span>
          {p.exists && (
            <button type="button" onClick={() => void TauriService.mpTestOpenPlace(paths, server, p.key)} title={t('disk.openFolder')} className="p-1 rounded text-slate-400 hover:text-slate-100 cursor-pointer">
              <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
};
