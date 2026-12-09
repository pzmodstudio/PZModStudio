import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AppProfile, GameLaunchMode, HealthReport, LaunchTarget, ModInfo } from '../../types';
import type { StudioPathsUI } from '../settings/SettingsModule';
import type { StarredEntry } from '../../utils/starred';
import type { UiMode } from '../../utils/uiMode';
import { healthVerdict } from '../../utils/healthVerdict';
import { SimpleHome } from '../home/SimpleHome';
import { HubBoard } from './HubBoard';
import { NoProfileGate } from './NoProfileGate';
import { FirstStepsCard } from './FirstStepsCard';
import { HubLayouts, boardOf, readHubLayouts, saveHubLayouts } from './hubLayout';
import { HubLevel } from './hubWidgets';
import { isStudioMod } from './hubData';
import { GoTo } from './widgets/common';
import { hubAddMenu } from './hubAddMenu';
import { useContextMenu } from '../common/ContextMenu';
import { screenMenu, withScreenItems } from '../../services/screenMenu';
import { Plus } from 'lucide-react';
import './hub.css';

interface Props {
  uiMode: UiMode;
  paths: StudioPathsUI;
  mods: ModInfo[];
  profile: AppProfile | null;
  profiles: AppProfile[];
  starred: StarredEntry[];
  report: HealthReport | null;
  checking: boolean;
  onPlay: (mode: GameLaunchMode, target: LaunchTarget) => void;
  go: GoTo;
  onShowMod: (modId: string) => void;
  onCreateProfile: (start: 'current' | 'none') => void;
  onCollectionProfile: (title: string, workshopIds: string[]) => void;
}

/** The developer options (Settings > Advanced): with them on, Complete is the Developer level. */
const useDeveloper = () => {
  const [on, setOn] = useState(() => localStorage.getItem('pz_show_advanced') === 'true');
  useEffect(() => {
    const change = (e: Event) => setOn(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener('pzms-advanced-changed', change);
    return () => window.removeEventListener('pzms-advanced-changed', change);
  }, []);
  return on;
};

/**
 * Where the Studio opens: what is on this PC (folders, mods, Steam) even before any profile, and
 * with one the cycle around it. Simple keeps its big Play and check-up on top of a smaller board.
 */
export const HubScreen: React.FC<Props> = (props) => {
  const { uiMode, paths, mods, profile, profiles, report, checking, onPlay, go, onCreateProfile, onCollectionProfile } = props;
  const { t } = useTranslation();
  const developer = useDeveloper();
  const level: HubLevel = uiMode === 'simple' ? 'simple' : developer ? 'dev' : 'full';
  const [layouts, setLayouts] = useState<HubLayouts>(() => readHubLayouts());
  const key = boardOf(level);
  const setBoard = (next: HubLayouts[typeof key]) => {
    const all = { ...layouts, [key]: next };
    setLayouts(all);
    saveHubLayouts(all);
  };
  // Right-click on the background (not on a card: cards have their own menu): the Hub's look,
  // then a card to add.
  const showMenu = useContextMenu();
  const backgroundMenu = (e: React.MouseEvent) => {
    const screen = screenMenu('HOME', { x: e.clientX, y: e.clientY });
    const cards = hubAddMenu(layouts[key], level, (id) => t(`hub.card.${id}`), setBoard);
    showMenu(e, withScreenItems(screen.items, cards), screen.subject ?? { label: t('hub.add.button'), icon: Plus });
  };

  const first = <FirstStepsCard paths={paths} profile={profile} profiles={profiles} go={go} />;
  const board = <HubBoard level={level} board={layouts[key]} onBoard={setBoard} paths={paths} mods={mods} profile={profile} profiles={profiles} starred={props.starred} go={go} onShowMod={props.onShowMod} />;
  const gameOn = mods.filter((m) => m.enabled && !isStudioMod(m.mod_id)).length;
  const gate = !profile && (
    <NoProfileGate gameOn={gameOn} profileCount={profiles.length} onCreate={onCreateProfile} onCollection={onCollectionProfile} onChoose={() => go('PROFILES')} />
  );

  if (level === 'simple' && profile) {
    return (
      <div data-help="hub.screen" className="flex-1 min-h-0 flex flex-col" onContextMenu={(e) => backgroundMenu(e)}>
        <SimpleHome paths={paths} profile={profile} mods={mods} report={report} checking={checking} onPlay={onPlay} onGo={(tab) => go(tab, tab === 'HEALTH' ? 'problems' : undefined)}>
          {first}
          {board}
        </SimpleHome>
      </div>
    );
  }

  const verdict = report ? healthVerdict(report.issues) : null;
  const onCount = mods.filter((m) => m.enabled && !isStudioMod(m.mod_id)).length;
  return (
    <div data-help="hub.screen" className="flex-1 min-h-0 overflow-y-auto p-6 font-sans" onContextMenu={(e) => backgroundMenu(e)}>
      <div className={`${level === 'simple' ? 'max-w-5xl' : 'max-w-[1500px]'} mx-auto flex flex-col gap-5`}>
        <header>
          <h1 className="pz-page-title text-2xl font-bold text-slate-100">{profile ? t('hub.hello.title') : t('hub.hello.welcome')}</h1>
          <p className="text-[13px] text-slate-300 mt-1">
            {profile
              ? [t('hub.hello.profile', { name: profile.name, count: onCount }), verdict && t(verdict.counts.act ? 'hub.hello.act' : 'hub.hello.noAct', { count: verdict.counts.act })]
                  .filter(Boolean)
                  .join(' · ')
              : t('hub.hello.found')}
          </p>
        </header>
        {gate}
        {first}
        {board}
      </div>
    </div>
  );
};
