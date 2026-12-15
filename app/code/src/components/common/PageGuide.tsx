import React from 'react';
import { Compass, HardDrive, Route, Target, UserCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { WhereThingsLive } from './WhereThingsLive';
import { openModKinds } from './ModKindsDialog';
import { GuidePage } from './screenGuides';

/**
 * What a screen is for, in four short lines anyone can read: what it does, whether you need it,
 * what it changes on disk, and how you get here. Shown first in the help column.
 */
export const PageGuide: React.FC<{ page: GuidePage }> = ({ page }) => {
  const { t, i18n } = useTranslation();
  const rows: { icon: React.ElementType; label: string; text: string }[] = [
    { icon: Target, label: t('guide.what'), text: t(`guide.${page}.what`) },
    { icon: UserCheck, label: t('guide.who'), text: t(`guide.${page}.who`) },
    { icon: HardDrive, label: t('guide.touches'), text: t(`guide.${page}.touches`) },
  ];
  if (i18n.exists(`guide.${page}.flow`)) rows.push({ icon: Route, label: t('guide.flow'), text: t(`guide.${page}.flow`) });

  return (
    <section className="pz-note pz-surface-paper rounded-xl border border-sky-800/60 bg-sky-950/20 p-3 flex flex-col gap-2" aria-label={t('guide.title')}>
      <div className="pz-heading flex items-center gap-1.5 text-[12px] font-bold text-sky-200">
        <Compass className="w-4 h-4 text-sky-300" aria-hidden="true" />
        {t('guide.title')}
      </div>
      <dl className="grid gap-1.5 text-xs">
        {rows.map(({ icon: Icon, label, text }) => (
          <div key={label} className="flex flex-col gap-0.5">
            <dt className="flex items-center gap-1.5 font-bold text-slate-200">
              <Icon className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
              {label}
            </dt>
            <dd className="text-slate-300 leading-relaxed pl-5">{text}</dd>
          </div>
        ))}
      </dl>
      <WhereThingsLive />
      <button type="button" onClick={openModKinds} className="self-start text-[11px] text-sky-300 hover:text-sky-200">{t('modKinds.open')}</button>
    </section>
  );
};
