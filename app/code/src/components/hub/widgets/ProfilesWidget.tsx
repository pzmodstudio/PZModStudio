import React from 'react';
import { useTranslation } from 'react-i18next';
import type { AppProfile, BrainSessionBrief, DiskReport } from '../../../types';
import { sessionText, sessionWentBadly } from '../../../utils/brain';
import { Stamp } from '../../../theme/ui';
import { ProfileRow } from '../hubData';
import { formatBytes } from '../../../utils/bytes';
import { profileDisk } from '../diskTotals';
import { requestPinFocus } from '../../../services/pins';
import { Go, GoTo, Muted, ago } from './common';

/** The profiles, the active one first, when each was last played; how this PC's last game ended. */
export const ProfilesWidget: React.FC<{ rows: ProfileRow[]; profiles: AppProfile[]; report: DiskReport | null; last: BrainSessionBrief | null; max: number; go: GoTo | null }> = ({ rows, profiles, report, last, max, go }) => {
  const { t, i18n } = useTranslation();
  const open = (id: string) =>
    go
      ? () => {
          requestPinFocus('profile', id);
          go('PROFILES');
        }
      : undefined;
  /** Its mods on and what their folders take, when the disk was measured. */
  const diskOf = (id: string, name: string) => {
    const p = profiles.find((x) => x.id === id);
    const on = p ? p.active_mod_ids.length : 0;
    const size = report ? formatBytes(profileDisk(report, name).bytes) : t('hub.collection.notMeasured');
    return t('hub.profiles.disk', { n: on, size });
  };
  const ended = last ? (sessionWentBadly(last) ? 'bad' : last.clean_exit || last.quit_to_menu ? 'ok' : 'cut') : null;
  return (
    <div className="flex flex-col">
      <div className="hub-flow">
      {rows.length === 0 && <Muted>{t('hub.profiles.none')}</Muted>}
      {rows.slice(0, max).map((r) => (
        <Go key={r.id} to={open(r.id)} className="hub-row w-full">
          <span className="min-w-0 flex flex-col">
            <span className="truncate" title={r.name}>
              {r.active ? '★ ' : ''}
              {r.name}
            </span>
            <span className="pz-quiet text-[10.5px] text-slate-500 truncate">{diskOf(r.id, r.name)}</span>
          </span>
          <span className="hub-r text-xs">{r.active ? t('hub.profiles.active') : r.lastPlayed ? ago(r.lastPlayed, i18n.language) : t('hub.profiles.never')}</span>
        </Go>
      ))}
      </div>
      {last && ended && (
        <div className="pz-quiet pt-3 flex items-center gap-2 text-[11px] text-slate-400" title={sessionText(last, t)}>
          <span>{t('hub.profiles.lastGame')}</span>
          <Stamp tone={ended === 'ok' ? 'ok' : ended === 'bad' ? 'bad' : 'warn'}>{t(`hub.profiles.ended.${ended}`)}</Stamp>
        </div>
      )}
    </div>
  );
};
