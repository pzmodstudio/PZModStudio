import React from 'react';
import { useTranslation } from 'react-i18next';

const Bubble: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="w-9 h-9 shrink-0 rounded-full grid place-items-center text-[12px] font-extrabold bg-amber-500 text-[#3a2a05] shadow-[inset_0_-3px_6px_rgba(80,50,0,.35),0_3px_8px_rgba(0,0,0,.3)]">
    {children}
  </span>
);

/** Steam (running or how to get it running) and the AI assistant, which is not in the Studio yet. */
export const AccountsWidget: React.FC<{ steam: boolean | null }> = ({ steam }) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col">
      <div className="hub-row">
        <Bubble>S</Bubble>
        <span className="flex flex-col min-w-0">
          <span>Steam</span>
          {steam === false && <span className="text-[11px] text-slate-400">{t('hub.accounts.steamHow')}</span>}
        </span>
        <span className={`hub-r text-xs font-bold ${steam ? 'text-emerald-300' : steam === false ? 'text-amber-300' : 'text-slate-400'}`}>
          {steam === null ? t('hub.accounts.checking') : steam ? t('hub.accounts.steamOn') : t('hub.accounts.steamOff')}
        </span>
      </div>
      <div className="hub-row">
        <Bubble>{t('hub.accounts.aiShort')}</Bubble>
        <span className="flex flex-col min-w-0">
          <span>{t('hub.accounts.ai')}</span>
          <span className="text-[11px] text-slate-400">{t('hub.accounts.aiComing')}</span>
        </span>
      </div>
    </div>
  );
};
