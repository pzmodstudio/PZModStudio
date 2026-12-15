import React from 'react';
import { useTranslation } from 'react-i18next';
import { tHtml } from '../../i18n/html';

export const DevTabIntro: React.FC<{ section: string }> = ({ section }) => {
  const { t } = useTranslation();
  return (
    <div className="max-w-3xl flex flex-col gap-1">
      <p className="pz-body text-xs text-slate-300 leading-relaxed">{t(`developer.${section}.lead`)}</p>
      <details className="pz-details" open>
        <summary className="text-[10.5px] text-slate-400 hover:text-slate-200 cursor-pointer select-none">{t('developer.howItWorks')}</summary>
        <p className="pz-quiet mt-1 text-[11px] text-slate-400 leading-relaxed" dangerouslySetInnerHTML={{ __html: tHtml(`developer.${section}.intro`) }} />
      </details>
    </div>
  );
};
