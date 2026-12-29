import React from 'react';
import { useTranslation } from 'react-i18next';
import { useGameLive } from '../../../hooks/useGameLive';
import { summarizeLive } from '../../../utils/liveStrip';
import { Go, GoTo } from './common';
import { goTo } from '../../common/goTo';

/** The running game, as the live strip reads it: only while it runs (the board leaves it out otherwise). */
export const LiveWidget: React.FC<{ go: GoTo | null }> = ({ go }) => {
  const { t } = useTranslation();
  const { snap } = useGameLive();
  const sum = summarizeLive(snap);
  if (!sum) return null;
  const cell = (label: string, value: React.ReactNode) => (
    <span className="flex flex-col">
      <span className="pz-quiet text-[10.5px] text-slate-400">{label}</span>
      <span className="pz-number text-lg font-bold">{value}</span>
    </span>
  );
  return (
    <Go to={go ? () => void goTo({screen:'MONITOR',sub:'gameLive'}) : undefined} className="flex flex-wrap gap-x-8 gap-y-2 w-full">
      {cell(t('hub.live.state'), sum.inGame ? t('liveStrip.playing') : t('liveStrip.open'))}
      {sum.fps != null && cell(t('monitor.live.fpsTitle'), Math.round(sum.fps))}
      {sum.worstMs != null && cell(t('hub.live.worst'), `${Math.round(sum.worstMs)} ms`)}
      {sum.errors != null && cell(t('hub.live.errors'), sum.errors)}
    </Go>
  );
};
