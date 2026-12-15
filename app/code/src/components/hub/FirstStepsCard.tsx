import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Circle, Loader2, X } from 'lucide-react';
import type { AppProfile } from '../../types';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { useAppearance } from '../../theme/useAppearance';
import { Button, Heading, Panel, Stamp } from '../../theme/ui';
import { goTo } from '../common/goTo';
import { FIRST_STEPS_HIDDEN_KEY, FirstStep, LOOK_CHOSEN_KEY, firstSteps, firstStepsProgress, lookChosen, showFirstSteps } from './firstSteps';
import { useSteamCheck } from './useHubData';
import type { GoTo } from './widgets/common';

interface Props {
  paths: StudioPathsUI;
  profile: AppProfile | null;
  profiles: AppProfile[];
  go: GoTo;
}

const readKey = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};

/** What is still missing to get the most out of the Studio, each with its own button; gone once complete or hidden. */
export const FirstStepsCard: React.FC<Props> = ({ paths, profile, profiles, go }) => {
  const { t } = useTranslation();
  const [look] = useAppearance();
  const [hidden, setHidden] = useState(() => readKey(FIRST_STEPS_HIDDEN_KEY) === '1');
  const steam = useSteamCheck(paths, !hidden);
  const items = firstSteps({
    gameDir: paths.pz_install_dir,
    zomboidDir: paths.user_zomboid_dir,
    pathsValid: paths.is_valid,
    steam: steam.ready,
    profileName: profile?.name ?? null,
    profileCount: profiles.length,
    lookChosen: lookChosen(look, readKey(LOOK_CHOSEN_KEY)),
  });
  if (!showFirstSteps(items, hidden)) return null;
  const { done, total } = firstStepsProgress(items);
  const survival = look.theme === 'survival';

  const hide = () => {
    try {
      localStorage.setItem(FIRST_STEPS_HIDDEN_KEY, '1');
    } catch {
      // hidden for this run
    }
    setHidden(true);
  };

  const action = (i: FirstStep): { label: string; run: () => void } | null => {
    switch (i.id) {
      case 'game':
      case 'zomboid':
        return { label: t('hub.firstSteps.choose'), run: () => void goTo({ screen: 'SETTINGS', sub: 'PATHS', target: 'settings.paths.autodetect' }) };
      case 'steam':
        return { label: t('hub.firstSteps.checkAgain'), run: steam.check };
      case 'profile':
        return { label: t(profiles.length ? 'hub.firstSteps.pickProfile' : 'hub.firstSteps.makeProfile'), run: () => go('PROFILES') };
      case 'look':
        return { label: t('hub.firstSteps.chooseLook'), run: () => void goTo({ screen: 'SETTINGS', sub: 'LOOK', target: 'settings.look.theme' }) };
    }
  };

  const title = (i: FirstStep) => {
    if (i.id === 'profile') return i.done ? t('hub.firstSteps.profile.done', { name: profile?.name ?? '' }) : t(profiles.length ? 'hub.firstSteps.profile.pick' : 'hub.firstSteps.profile.todo');
    return t(`hub.firstSteps.${i.id}.${i.done ? 'done' : 'todo'}`);
  };

  return (
    <Panel as="section" surface="paper" tape data-help="hub.firstSteps" aria-label={t('hub.firstSteps.title')} className="hub-first p-4 flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Heading as="h2" className="text-[11px] flex-1" right={<span className="text-[11px] normal-case tracking-normal font-bold">{t('hub.firstSteps.progress', { done, total })}</span>}>
          {t('hub.firstSteps.title')}
        </Heading>
        <button type="button" onClick={hide} className="p-1 rounded hover:bg-slate-800 text-slate-400 cursor-pointer" title={t('hub.firstSteps.hideTitle')} aria-label={t('hub.firstSteps.hide')}>
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      <div className="hub-first-bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={t('hub.firstSteps.progress', { done, total })}>
        <span style={{ width: `${(done / total) * 100}%` }} />
      </div>
      <ul className="hub-first-list">
        {items.map((i) => {
          const act = !i.done && !i.pending ? action(i) : null;
          return (
            <li key={i.id} className={`hub-first-item${i.done ? ' is-done' : ''}`}>
              <div className="flex items-start gap-2 min-h-[22px]">
                {i.done ? (
                  survival ? (
                    <Stamp tone="ok" className="hub-first-stamp">{t('hub.firstSteps.stamp')}</Stamp>
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-label={t('hub.firstSteps.stamp')} />
                  )
                ) : i.pending ? (
                  <Loader2 className="w-4 h-4 text-slate-400 shrink-0 mt-0.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
                )}
              </div>
              <div className="text-[13px] font-bold text-slate-100 leading-snug">
                {i.pending ? t('hub.firstSteps.steam.checking') : title(i)}
                {i.optional && !i.done && <span className="font-normal text-slate-400"> · {t('hub.firstSteps.optional')}</span>}
              </div>
              {!i.done && <p className="pz-quiet text-[11px] text-slate-400 leading-relaxed">{t(`hub.firstSteps.${i.id}.hint`)}</p>}
              {act && (
                <Button size="sm" kind={i.optional ? 'pill' : 'primary'} onClick={act.run} className="self-start mt-auto">
                  {act.label}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
};
