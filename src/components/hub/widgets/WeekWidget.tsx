import React from 'react';
import { useTranslation } from 'react-i18next';
import { WeekCycle, hoursText } from '../hubData';
import { Go, GoTo, Muted } from './common';

/** The last seven days of the cycle: played, seen, learned, fixed, and whether the fixes worked. */
export const WeekWidget: React.FC<{ week: WeekCycle | null; compact: boolean; go: GoTo | null }> = ({ week, compact, go }) => {
  const { t } = useTranslation();
  if (!week) return <Muted>{t('hub.week.reading')}</Muted>;
  if (week.sessions + week.servers === 0) return <Muted>{t('hub.week.none')}</Muted>;
  const doctor = go ? () => go('HEALTH', 'home') : undefined;
  const monitor = go ? () => go('MONITOR') : undefined;

  if (compact) {
    return (
      <Go to={doctor} className="text-[14px] leading-relaxed">
        {t('hub.week.sentence', { count: week.sessions, hours: hoursText(week.minutes) })}{' '}
        {t('hub.week.sentenceErrors', { count: week.newErrors })}{' '}
        {week.fixes > 0 && t('hub.week.sentenceFixes', { count: week.fixes, worked: week.worked })}
      </Go>
    );
  }

  const steps: { n: React.ReactNode; label: string; sub: string; to?: () => void }[] = [
    { n: week.sessions, label: t('hub.week.played'), sub: t('hub.week.playedSub', { count: week.wentBadly }), to: doctor },
    { n: week.newErrors, label: t('hub.week.seen'), sub: t('hub.week.seenSub'), to: monitor },
    { n: week.learned, label: t('hub.week.learned'), sub: t('hub.week.learnedSub'), to: doctor },
    { n: week.fixes, label: t('hub.week.fixes'), sub: t('hub.week.fixesSub'), to: doctor },
    { n: week.fixes ? t('hub.week.ofN', { n: week.worked, of: week.fixes }) : '0', label: t('hub.week.worked'), sub: t('hub.week.workedSub', { no: week.notWorked, wait: week.waiting }), to: doctor },
    { n: week.crashes, label: t('hub.week.crashes'), sub: t('hub.week.crashesSub'), to: doctor },
  ];
  return (
    <div>
      <div className="hub-tape">
        <span className="hub-reel" aria-hidden="true" />
        <span className="flex-1 uppercase">{t('hub.week.tape', { count: week.sessions, hours: hoursText(week.minutes) })}</span>
        <span className="hub-reel" aria-hidden="true" />
      </div>
      <div className="hub-perf" aria-hidden="true" />
      <div className="hub-steps">
        {steps.map((s) => (
          <Go key={s.label} to={s.to} className="hub-step">
            <div className="hub-step-n">{s.n}</div>
            <div className="text-[11.5px] text-slate-300 mt-1">{s.label}</div>
            <div className="text-[10.5px] text-slate-500 mt-1">{s.sub}</div>
          </Go>
        ))}
      </div>
    </div>
  );
};
