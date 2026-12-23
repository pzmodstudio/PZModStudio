import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { formatBytes } from '../../utils/bytes';
import { StudioHomePlan, planFolders, planGroups } from '../../services/studioHome';
import type { StudioHomeMode } from './StudioHomeDialog';

export const StudioHomeDetails: React.FC<{ plan: StudioHomePlan | null; mode: StudioHomeMode }> = ({ plan, mode }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const groups = planGroups(plan);
  const folders = planFolders(plan);
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <section className="flex flex-col gap-1.5">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="self-start flex items-center gap-1 font-semibold underline-offset-2 hover:underline cursor-pointer">
        <Chevron className="w-3.5 h-3.5" aria-hidden="true" /> {t('studioHome.details')}
      </button>
      {open && (
        <div className="flex flex-col gap-1.5 pl-4 border-l border-current/20">
          <p>{t(`studioHome.blurb_${mode}`)}</p>
          {groups.length > 0 && (
            <ul className="flex flex-col gap-0.5">
              {groups.map((g) => (
                <li key={g.group} className="flex justify-between gap-2">
                  <span>
                    {t(`studioHome.group_${g.group}`, { defaultValue: g.group })}
                    {g.later && <span className="opacity-75"> · {t('studioHome.later')}</span>}
                  </span>
                  <span className="font-mono">{formatBytes(g.bytes)}</span>
                </li>
              ))}
            </ul>
          )}
          {folders.length > 1 && <p>{t('studioHome.folders', { count: folders.length, list: folders.join(', ') })}</p>}
          <div className="font-semibold mt-1">{t('studioHome.insideTitle')}</div>
          <p>{t('studioHome.insideText')}</p>
          <div className="font-semibold mt-1">{t('studioHome.outsideTitle')}</div>
          <p>{t('studioHome.outsideText')}</p>
          <p>{t('studioHome.frozenText')}</p>
          <p>{t('studioHome.webviewText')}</p>
          <p>{t('studioHome.how')}</p>
        </div>
      )}
    </section>
  );
};
