import { useCallback, useEffect, useRef, useState } from 'react';
import i18next from 'i18next';
import { ActiveTab, AppProfile, GameLaunchMode, LaunchTarget, ModInfo, profileBuildMajor } from '../types';
import type { StudioPathsUI } from '../components/settings/SettingsModule';
import { TauriService, reportBackendError, reportNotice, BISECT_LIST_HELD } from '../services/tauri';
import { watchGameOpen } from '../services/gameOpen';
import { ask } from '../components/common/ask';
import { reviewJava } from '../components/common/javaReview';
import { BuildsApi, errText } from '../components/builds/buildsApi';
import { BuildChoice, LAUNCHED_EVENT, SAVED_KEY, choiceLabel, needsBuildRoute, openGameBuilds, pickChoice, problemCode, problemText } from '../components/builds/gameBuilds';
import { prelaunchText } from '../utils/brain';
import { launchOnlyIds, memoryShortKey, memoryShortParams, opensMonitorAfter, playBlockers, reportForPlay, waitsOnOpenPackage } from '../utils/playGate';
import { checkWithin, runOnce } from '../utils/playMemory';
import { readUiMode } from '../utils/uiMode';
import { issueText } from '../i18n/backendText';
import type { useModHealth } from './useModHealth';

const DEV_LAUNCH_KEY = 'pzms_dev_launch';

interface LaunchInput {
  paths: StudioPathsUI;
  mods: ModInfo[];
  activeProfile: AppProfile | null;
  health: Pick<ReturnType<typeof useModHealth>, 'report'>;
  refreshActiveProfile: () => Promise<AppProfile | null>;
  show: (tab: ActiveTab) => void;
  handleApplyPresetLoadOrder: (presetLoadOrder: string[], activeIds: string[]) => void;
}

export const useLaunch = ({ paths, mods, activeProfile, health, refreshActiveProfile, show, handleApplyPresetLoadOrder }: LaunchInput) => {
  const [pendingLaunchMode, setPendingLaunchMode] = useState<GameLaunchMode | null>(null);
  const launchTargetRef = useRef<LaunchTarget>({ kind: 'menu' });
  const playChecksRef = useRef(false);
  const [playStep, setPlayStep] = useState<string | null>(null);
  const approvedJava = useRef<boolean | null>(null);
  const useApproved = (only: boolean) => { approvedJava.current = only; };
  const launchBuildRef = useRef<BuildChoice | null>(null);
  const [skipNoMergeWarning, setSkipNoMergeWarning] = useState<boolean>(() => localStorage.getItem('pz_skip_no_merge_warning') === 'true');
  const [skipDefinitionWarning, setSkipDefinitionWarning] = useState<boolean>(() => localStorage.getItem('pz_skip_definition_warning') === 'true');

  const unmergedFiles = (health.report?.issues ?? []).filter((i) => i.code === 'file_conflict' || i.code === 'file_conflict_stale');
  const unsettledDefinitions = (health.report?.issues ?? []).filter((i) =>
    ['script_definition_stale', 'translation_stale'].includes(i.code));

  const executeLaunch = async (mode: GameLaunchMode = 'DEBUG_FULLSCREEN', onlyIds?: string[]) => {
    try {
      const hunt = await TauriService.bisectState(paths);
      if (hunt && hunt.phase !== 'Done') {
        if (onlyIds) {
          reportBackendError(i18next.t('monitor.bisect.title'), BISECT_LIST_HELD);
          return;
        }
      } else {
        const activeModIds = onlyIds ?? mods.filter((m) => m.enabled).map((m) => m.mod_id);
        await TauriService.writeModListIni(paths.mod_list_ini_path, activeModIds);
      }

      const target = launchTargetRef.current;
      try {
        await TauriService.setLaunchSave(paths, target.kind === 'save' ? target.id : null);
      } catch (err) {
        if (target.kind === 'save') {
          reportBackendError(i18next.t('header.target.saveFailed', { name: target.label }), err);
          return;
        }
      }

      const build = launchBuildRef.current;
      if (build) {
        await startBuild(build, mode);
      } else {
        await TauriService.launchSandbox({
          pz_install_dir: paths.pz_install_dir,
          user_zomboid_dir: paths.user_zomboid_dir,
          test_mode: mode,
        }, approvedJava.current === true, approvedJava.current === false);
      }

      if (activeProfile && !build) {
        await TauriService.markProfilePlayed(paths.user_zomboid_dir, activeProfile.id);
        void refreshActiveProfile();
      }

      if (opensMonitorAfter(mode, readUiMode())) {
        show('MONITOR');
      }
    } catch {
    }
  };

  const startBuild = async (build: BuildChoice, mode: GameLaunchMode) => {
    try {
      await BuildsApi.launch(paths, build.key, mode);
      window.dispatchEvent(new Event(LAUNCHED_EVENT));
    } catch (err) {
      reportBackendError(i18next.t('builds.play.failed', { name: choiceLabel(build, i18next.t) }), problemText(errText(err), i18next.t));
      throw err;
    }
  };

  const runSandbox = async (mode: GameLaunchMode, target: LaunchTarget) => {
    await runOnce(playChecksRef, () => handleRunSandbox(mode, target));
  };

  const handleRunSandbox = async (mode: GameLaunchMode = 'DEBUG_FULLSCREEN', target: LaunchTarget = { kind: 'menu' }) => {
    launchTargetRef.current = target;
    const build = await BuildsApi.view(paths).then((v) => pickChoice(v, localStorage.getItem(SAVED_KEY))).catch(() => null);
    approvedJava.current = null;
    launchBuildRef.current = null;
    if (build?.problem) {
      reportNotice(problemText(build.problem, i18next.t));
      openGameBuilds(problemCode(build.problem) === 'data_missing' ? 'data' : '');
      return;
    }
    if (needsBuildRoute(build) && target.kind === 'server') {
      reportNotice(i18next.t('builds.play.menuOnly'));
      return;
    }
    if (build && build.data === 'prerelease') {
      if (target.kind !== 'menu') {
        reportNotice(i18next.t('builds.play.menuOnly'));
        return;
      }
      if (await reviewJava({ paths, build })) await startBuild(build, mode).catch(() => undefined);
      return;
    }
    if (needsBuildRoute(build)) launchBuildRef.current = build;
    if (target.kind !== 'server') {
      const ids = mods.filter(m => m.enabled).map(m => m.mod_id);
      const profileId = needsBuildRoute(build) ? undefined : activeProfile?.id;
      const java = ids.some(id => /(^|[\\/])ZombieBuddy$/i.test(id));
      if ((java || profileId) && !(await reviewJava({ paths, ids, build, profileId, guardianOnly: !java, useApproved: needsBuildRoute(build) ? undefined : useApproved }))) return;
    }
    if (target.kind === 'server') {
      try {
        await TauriService.joinServer(paths, target.address, target.name, null, null, mode);
        if (mode.includes('DEBUG') && readUiMode() !== 'simple') show('MONITOR');
      } catch (err) {
        reportBackendError(i18next.t('header.target.serverFailed', { name: target.name }), err);
      }
      return;
    }
    const gateReport = await reportForPlay(build, health.report, (v) => TauriService.getModHealth(paths, mods.filter((m) => m.enabled).map((m) => m.mod_id), true, v).then((h) => h.report).catch(() => null));
    const installed = gateReport?.game_version ?? null;
    const profileMajor = profileBuildMajor(activeProfile);
    if (installed && profileMajor && profileMajor !== installed.split('.')[0]) {
      const why = activeProfile?.target_build
        ? i18next.t('app.build.setFor', { name: activeProfile.name, build: profileMajor })
        : i18next.t('app.build.lastPlayed', { name: activeProfile!.name, build: activeProfile!.last_played_build });
      const ok = await ask({
        title: i18next.t('dialogs.ask.beforePlay'),
        body: i18next.t('app.build.confirm', { why, installed, profile: profileMajor, major: installed.split('.')[0] }),
        confirm: i18next.t('dialogs.ask.playAnyway'),
      });
      if (!ok) return;
    }

    const warn = await TauriService.brainPrelaunch(paths, mods.filter((m) => m.enabled).map((m) => m.mod_id));
    if (warn) {
      const names = new Map(mods.map((m) => [m.mod_id, m.name]));
      const text = prelaunchText(warn, (id) => names.get(id) ?? id, i18next.t);
      if (!(await ask({ title: i18next.t('dialogs.ask.beforePlay'), body: `${text}\n\n${i18next.t('brain.prelaunch.confirm')}`, confirm: i18next.t('dialogs.ask.playAnyway') }))) return;
    }

    const memoryDir = build && needsBuildRoute(build) ? build.dir : null;
    const activeIds = mods.filter((m) => m.enabled).map((m) => m.mod_id);
    setPlayStep(i18next.t('app.launch.memoryStep'));
    const memory = await checkWithin(
      () => TauriService.commitGuard(paths, memoryDir, activeIds),
      () => TauriService.commitGuard(paths, memoryDir, activeIds, false),
    ).finally(() => setPlayStep(null));
    if (memory.timedOut) reportNotice(i18next.t('app.launch.memorySlow'));
    const commit = memory.result;
    if (commit?.short) {
      const body = i18next.t(memoryShortKey(commit), memoryShortParams(commit));
      if (!(await ask({ title: i18next.t('dialogs.ask.beforePlay'), body, confirm: i18next.t('dialogs.ask.playAnyway') }))) return;
    }

    const blockers = playBlockers(gateReport?.issues ?? []);
    if (blockers.length > 0) {
      const lines = blockers.slice(0, 3).map((i) => `• ${issueText(i)}`).join('\n');
      const more = blockers.length > 3 ? `\n${i18next.t('app.launch.mustActMore', { count: blockers.length - 3 })}` : '';
      const body = `${i18next.t('app.launch.mustAct', { count: blockers.length })}\n\n${lines}${more}`;
      if (!(await ask({ title: i18next.t('dialogs.ask.beforePlay'), body, confirm: i18next.t('dialogs.ask.playAnyway'), danger: true }))) return;
    }

    if (waitsOnOpenPackage(mods)) {
      setPendingLaunchMode(mode);
      return;
    }
    await executeLaunch(mode);
  };

  const [devLaunch, setDevLaunchState] = useState<{ modId: string; since: string; saved: ModInfo[] } | null>(() => {
    try {
      const raw = localStorage.getItem(DEV_LAUNCH_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const setDevLaunch = (value: { modId: string; since: string; saved: ModInfo[] } | null) => {
    setDevLaunchState(value);
    try {
      if (value) localStorage.setItem(DEV_LAUNCH_KEY, JSON.stringify(value));
      else localStorage.removeItem(DEV_LAUNCH_KEY);
    } catch {
    }
  };
  const devLaunchFromEarlierSession = useRef(devLaunch !== null);
  const restoreDevList = useCallback(() => {
    if (!devLaunch) return;
    devLaunchFromEarlierSession.current = false;
    const saved = devLaunch.saved;
    setDevLaunch(null);
    handleApplyPresetLoadOrder(saved.map((m) => m.mod_id), saved.filter((m) => m.enabled).map((m) => m.mod_id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [devLaunch, mods]);
  const launchOnly = async (modId: string) => {
    approvedJava.current = null;
    const wanted = launchOnlyIds(mods, modId);
    if ([...wanted].some(id => /(^|[\\/])ZombieBuddy$/i.test(id)) && !(await reviewJava({ paths, ids: [...wanted], useApproved }))) return;
    setDevLaunch({ modId, since: new Date().toLocaleTimeString(), saved: mods.map((m) => ({ ...m })) });
    handleApplyPresetLoadOrder(mods.map((m) => m.mod_id), [...wanted]);
    await executeLaunch('DEBUG_WINDOWED', mods.map((m) => m.mod_id).filter((id) => wanted.has(id)));
  };
  useEffect(() => {
    if (!devLaunch || mods.length === 0) return;
    let seenRunning = devLaunchFromEarlierSession.current;
    return watchGameOpen((pid) => {
      if (pid !== null) seenRunning = true;
      else if (seenRunning) restoreDevList();
    }, 5000);
  }, [devLaunch, restoreDevList, mods.length]);

  return {
    pendingLaunchMode, setPendingLaunchMode, playStep, skipNoMergeWarning, setSkipNoMergeWarning, skipDefinitionWarning, setSkipDefinitionWarning,
    unmergedFiles, unsettledDefinitions, executeLaunch, runSandbox, devLaunch, restoreDevList, launchOnly,
  };
};
