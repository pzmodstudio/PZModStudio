import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Check, Layers } from 'lucide-react';
import { profileMembers } from '../../types';
import { AppWin } from '../../utils/windows';
import { winMinimise } from '../../services/windows';
import { ModItemList } from '../mods/ModItem';
import { ProfileDiskSize } from '../instances/ProfileDiskSize';
import { useViewerHost } from './viewerHost';

/** A profile at a glance: what it is and its mods in load order, each the shared mod row (right-click its menu, double-click its window). */
export const ProfileViewer: React.FC<{ win: AppWin }> = ({ win }) => {
  const { t } = useTranslation();
  const h = useViewerHost();
  const p = h.profiles.find((x) => x.id === win.target);
  if (!p) return <div className="pz-quiet h-full flex items-center justify-center p-6 text-xs text-slate-400">{t('windows.profileGone', { name: win.title })}</div>;

  const members = new Set(profileMembers(p));
  const on = new Set(p.active_mod_ids);
  const order = [...p.load_order.filter((id) => members.has(id)), ...[...members].filter((id) => !p.load_order.includes(id))];
  const items = order.map((id) => ({ id, on: on.has(id) }));
  const build = p.target_build ? t('profiles.buildSet', { build: p.target_build }) : p.last_played_build ? t('profiles.playedOn', { build: p.last_played_build }) : null;

  return (
    <div className="p-4 flex flex-col gap-3 text-xs">
      <div className="flex items-start gap-2">
        <Layers className={`w-5 h-5 mt-0.5 shrink-0 ${p.is_active ? 'text-emerald-400' : 'text-slate-400'}`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h3 className="pz-section-title text-sm font-bold text-slate-100 break-words">{p.name}</h3>
          <p className="text-slate-400 leading-relaxed">{p.description || t('profiles.defaultDescription')}</p>
        </div>
        {p.is_active && (
          <span className="pz-stamp-s shrink-0 flex items-center gap-1 px-1.5 py-0.5 rounded border border-emerald-600/60 text-[10px] font-bold text-emerald-300">
            <Check className="w-3 h-3" aria-hidden="true" /> {t('profiles.active')}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-slate-400">
        <span className="text-emerald-400 font-bold">{t('profiles.activeOf', { count: p.active_mod_ids.length, total: members.size })}</span>
        <span aria-hidden="true">•</span>
        <ProfileDiskSize paths={h.paths} name={p.name} />
        {build && (
          <>
            <span aria-hidden="true">•</span>
            <span>{build}</span>
          </>
        )}
      </div>
      <button data-tone="neutral"
        type="button"
        onClick={() => {
          winMinimise(win.id);
          h.onShowProfiles(p.id);
        }}
        className="pz-btn self-start flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold cursor-pointer"
      >
        {t('windows.showInProfiles')} <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      <ModItemList
        kind="profile"
        label={t('windows.profileMods', { count: order.length })}
        numbered
        items={items}
        onToggle={p.is_active ? h.onToggleMod : null}
        toggleReason={t('modItem.toggleOnlyActive')}
        maxHeight="min(64vh, 640px)"
      />
    </div>
  );
};
