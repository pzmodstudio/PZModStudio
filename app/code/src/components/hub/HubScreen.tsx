import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AppProfile, GameLaunchMode, HealthReport, LaunchTarget, ModInfo } from '../../types';
import type { StudioPathsUI } from '../settings/SettingsModule';
import type { StarredEntry } from '../../utils/starred';
import type { UiMode } from '../../utils/uiMode';
import { healthVerdict } from '../../utils/healthVerdict';
import { diagGroups } from '../../utils/diagGroups';
import { SimpleHome } from '../home/SimpleHome';
import { HubBoard } from './HubBoard';
import { NoProfileGate } from './NoProfileGate';
import { FirstStepsCard } from './FirstStepsCard';
import { DoctorHubNotes } from '../doctor/DoctorHubNotes';
import { HubLayouts, boardOf, readHubLayouts, saveHubLayouts } from './hubLayout';
import { useDeveloper } from '../../hooks/useDeveloper';
import { HubLevel } from './hubWidgets';
import { GoTo } from './widgets/common';
import { hubAddMenu } from './hubAddMenu';
import { useContextMenu } from '../common/ContextMenu';
import { screenMenu, withScreenItems } from '../../services/screenMenu';
import { Plus, Layers, Stethoscope, House } from 'lucide-react';
import { useAppearance } from '../../theme/useAppearance';
import { readRefuge, refugeKey, saveRefuge } from './refugeData';
import { refugeWords } from './refugeWords';
import { RefugeHome } from './RefugeHome';
import { Button } from '../../theme/ui';
import { STATE_STYLE } from '../../utils/issueState';
import './hub.css';
import './hubLook.css';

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

/**
 * Where the Studio opens: what is on this PC (folders, mods, Steam) even before any profile, and
 * with one the cycle around it. Simple keeps its big Play and check-up on top of a smaller board.
 */
export const HubScreen: React.FC<Props> = (props) => {
  const { uiMode, paths, mods, profile, profiles, report, checking, onPlay, go, onCreateProfile, onCollectionProfile } = props;
  const { t, i18n } = useTranslation();
  const [look] = useAppearance();
  const [refuge, setRefuge] = useState(() => readRefuge(refugeKey) === '1');
  const enter = (value: boolean) => {
    setRefuge(value);
    saveRefuge(refugeKey, value ? '1' : '0');
  };
  const developer = useDeveloper();
  const level: HubLevel = uiMode === 'simple' ? 'simple' : developer ? 'dev' : 'full';
  const [layouts, setLayouts] = useState<HubLayouts>(() => readHubLayouts());
  const [picking, setPicking] = useState(false);
  const key = boardOf(level);
  const setBoard = (next: HubLayouts[typeof key]) => {
    const all = { ...layouts, [key]: next };
    setLayouts(all);
    saveHubLayouts(all);
  };
  const showMenu = useContextMenu();
  const backgroundMenu = (e: React.MouseEvent) => {
    const screen = screenMenu('HOME', { x: e.clientX, y: e.clientY });
    const cards = layouts[key].frozen ? [] : hubAddMenu(layouts[key], level, t('hub.picker.open'), () => setPicking(true));
    showMenu(e, withScreenItems(screen.items, cards), screen.subject ?? { label: t('hub.add.button'), icon: Plus });
  };

  const shelter = look.theme === 'survival' && profile && (
    <Button size="sm" tone="neutral" onClick={() => enter(true)}><House size={15} />{refugeWords(i18n.language).open}</Button>
  );
  if (shelter && profile && refuge) {
    return <RefugeHome {...props} profile={profile} onBack={() => enter(false)} />;
  }
  const first = (
    <>
      <DoctorHubNotes paths={paths} mods={mods} />
      <FirstStepsCard paths={paths} profile={profile} profiles={profiles} go={go} />
    </>
  );
  const board = <HubBoard key={key} level={level} board={layouts[key]} onBoard={setBoard} paths={paths} mods={mods} profile={profile} profiles={profiles} starred={props.starred} go={go} onShowMod={props.onShowMod} picking={picking} onPicking={setPicking} />;
  // Every mod on counts, the Studio's own too (they are mods like any other).
  const gameOn = mods.filter((m) => m.enabled).length;
  const gate = !profile && (
    <NoProfileGate gameOn={gameOn} profileCount={profiles.length} onCreate={onCreateProfile} onCollection={onCollectionProfile} onChoose={() => go('PROFILES')} />
  );

  if (level === 'simple' && profile) {
    return (
      <div data-help="hub.screen" data-menu-subject="background" data-look-tab="HOME" className="pz-renew flex-1 min-h-0 flex flex-col" onContextMenu={(e) => backgroundMenu(e)}>
        <SimpleHome paths={paths} profile={profile} mods={mods} report={report} checking={checking} onPlay={onPlay} onGo={(tab, sub) => go(tab, sub ?? (tab === 'HEALTH' ? 'problems' : undefined))}>
          {shelter}
          {first}
          {board}
        </SimpleHome>
      </div>
    );
  }

  const verdict = report ? healthVerdict(diagGroups(report.issues).shown) : null;
  const state = verdict?.level === 'act' ? 'act' : verdict?.level === 'recommended' ? 'recommended' : 'handled';
  return (
    <div data-help="hub.screen" data-menu-subject="background" data-look-tab="HOME" className="pz-renew flex-1 min-h-0 overflow-y-auto p-6 font-sans" onContextMenu={(e) => backgroundMenu(e)}>
      <div className={`${level === 'simple' ? 'max-w-5xl' : 'max-w-[1500px]'} mx-auto flex flex-col gap-5`}>
        <header data-menu-subject="banner" className="pz-workhead flex flex-wrap items-center justify-between gap-3 pl-4">
          <h1 className="pz-page-title text-2xl font-bold text-slate-100">{profile ? t('hub.hello.title') : t('hub.hello.welcome')}</h1>
          {profile ? (
            <div className="pz-actions">
              {shelter}
              <Button size="sm" onClick={() => go('PROFILES')} title={t('nav.profiles')} className="whitespace-normal [overflow-wrap:anywhere]">
                <Layers size={15} aria-hidden="true" />
                {t('hub.hello.profile', { name: profile.name, count: gameOn })}
              </Button>
              {verdict && <Button size="sm" onClick={() => go('HEALTH', 'home')} title={t('nav.health')} className={STATE_STYLE[state].chip}>
                <Stethoscope size={15} aria-hidden="true" />
                {t('nav.health')} · {state === 'recommended'
                  ? t('health.state.recommended.title') + ' · ' + verdict.counts.recommended
                  : t(verdict.counts.act ? 'hub.hello.act' : 'hub.hello.noAct', { count: verdict.counts.act })}
              </Button>}
            </div>
          ) : <p className="pz-body text-[13px] text-slate-300 mt-1">{t('hub.hello.found')}</p>}
        </header>
        {gate}
        {first}
        {board}
      </div>
    </div>
  );
};
