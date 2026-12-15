import React from 'react';
import { useTranslation } from 'react-i18next';
import { restoreDismissed, stripPrefs, useDismissedCount } from '../../services/noticeStrip';
import { Button, Panel } from '../../theme/ui';

const Switch: React.FC<{ on: boolean; label: string; onChange: (on: boolean) => void }> = ({ on, label, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    onClick={() => onChange(!on)}
    className={`pz-toggle w-10 h-5 shrink-0 p-0.5 flex items-center transition cursor-pointer ${on ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'}`}
  >
    <span className="w-4 h-4 rounded-full bg-white shadow-md" />
  </button>
);

export const NoticeStripCard: React.FC = () => {
  const { t } = useTranslation();
  const prefs = stripPrefs.use();
  const closed = useDismissedCount();
  const rows = [
    { key: 'tips', on: prefs.tips, set: (on: boolean) => stripPrefs.set({ ...prefs, tips: on }) },
    { key: 'ticker', on: prefs.ticker, set: (on: boolean) => stripPrefs.set({ ...prefs, ticker: on }) },
  ];
  return (
    <Panel className="p-4 flex flex-col gap-3">
      <div className="space-y-1">
        <div className="text-xs font-bold text-slate-200">{t('strip.settings.title')}</div>
        <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t('strip.settings.blurb')}</p>
      </div>
      {rows.map((r) => (
        <div key={r.key} className="flex items-start justify-between gap-4">
          <div className="space-y-0.5">
            <div className="text-[12px] font-semibold text-slate-200">{t(`strip.settings.${r.key}`)}</div>
            <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t(`strip.settings.${r.key}Blurb`)}</p>
          </div>
          <Switch on={r.on} label={t(`strip.settings.${r.key}`)} onChange={r.set} />
        </div>
      ))}
      {closed > 0 && (
        <div className="flex items-start justify-between gap-4">
          <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t('strip.settings.restoreBlurb', { count: closed })}</p>
          <Button size="sm" onClick={restoreDismissed}>{t('strip.settings.restore')}</Button>
        </div>
      )}
    </Panel>
  );
};
