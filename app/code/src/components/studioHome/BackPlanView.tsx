import React from 'react';
import { useModeText } from '../../hooks/useModeText';
import { mediaSize } from '../../services/media';
import { StudioHomePlan, planGroups } from '../../services/studioHome';
import type { BackPlan } from '../../services/studioBack';
import { MoreDetails } from '../common/MoreDetails';

const quiet = 'pz-quiet opacity-80';

export const BackPlanView: React.FC<{ plan: BackPlan }> = ({ plan }) => {
  const { tm, t } = useModeText();
  const groups = planGroups({ items: plan.items } as StudioHomePlan);
  const paths = [`${plan.from_home}  →  ${plan.to}`, ...plan.items.map((i) => `${t(`studioHome.group_${i.group}`, { defaultValue: i.group })}: ${i.from.join(', ')}  →  ${i.to}`)].join('\n');
  return (
    <section className="flex flex-col gap-1">
      <p className="font-semibold">{tm('studioBack.size', { size: mediaSize(plan.bytes) || '0 KB', count: plan.files })}</p>
      <p>{tm(plan.copy_bytes > 0 ? 'studioBack.otherDrive' : 'studioBack.sameDrive', { size: mediaSize(plan.copy_bytes) })}</p>
      {plan.free_bytes != null && <p className={quiet}>{tm('studioBack.room', { free: mediaSize(plan.free_bytes), drive: plan.drive })}</p>}
      <ul className="flex flex-wrap gap-x-3 gap-y-0.5">
        {groups.map((g) => (
          <li key={g.group} className={quiet}>
            {t(`studioHome.group_${g.group}`, { defaultValue: g.group })} · {mediaSize(g.bytes) || '0 KB'}
            {g.later ? ` · ${tm('studioBack.later')}` : ''}
          </li>
        ))}
      </ul>
      <MoreDetails label={tm('studioBack.pathsTitle')}>{paths}</MoreDetails>
      {plan.left_behind.length > 0 && (
        <div className="mt-1">
          <p className="font-semibold">{tm('studioBack.leftTitle', { count: plan.left_behind.length })}</p>
          <p className={quiet}>{tm('studioBack.leftBody')}</p>
          <MoreDetails label={tm('studioBack.pathsTitle')}>{plan.left_behind.map((l) => `${l.path}  (${l.zomboid ?? '?'}, ${mediaSize(l.bytes) || '0 KB'}, ${tm(`studioBack.why_${l.why}`)})`).join('\n')}</MoreDetails>
        </div>
      )}
      {plan.stays.length > 0 && (
        <div className="mt-1">
          <p className="font-semibold">{tm('studioBack.staysTitle')}</p>
          <p className={quiet}>{tm('studioBack.staysBody')}</p>
          <MoreDetails label={tm('studioBack.pathsTitle')}>{plan.stays.map((s) => s.path).join('\n')}</MoreDetails>
        </div>
      )}
    </section>
  );
};
