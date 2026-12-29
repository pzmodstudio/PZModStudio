import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Brain, Gamepad2, Info, Loader2, Server } from 'lucide-react';
import { BootTimes, GameMemory, HealthReport, LearnedSummary, MpTestProcess, MpTestStatus } from '../../types';
import { StudioPathsUI } from '../settings/SettingsModule';
import { TauriService } from '../../services/tauri';
import { ResourceMeter } from '../common/ResourceMeter';
import { ProcessCard } from '../server/MpTestPanel';
import { isWindows } from '../../utils/platform';
import { Panel } from '../../theme/ui';

export type DiagSection = 'mods' | 'game' | 'server';

/**
 * Every game and server process on this PC (the same reading as the multiplayer test's cards),
 * asked again every `everyMs` while the page shows it. null until the first answer.
 */
export function useProcesses(paths: StudioPathsUI, everyMs = 2000): MpTestStatus | null {
  const [status, setStatus] = useState<MpTestStatus | null>(null);
  useEffect(() => {
    let cancelled = false;
    const read = () =>
      TauriService.mpTestStatus(paths)
        .then((s) => !cancelled && setStatus(s))
        .catch(() => undefined);
    void read();
    const id = window.setInterval(read, everyMs);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [paths, everyMs]);
  return status;
}

/** The game's facts that do not change while it runs: its memory limit, out-of-memory sessions, last start. */
function useGameFacts(paths: StudioPathsUI) {
  const [memory, setMemory] = useState<GameMemory | null>(null);
  const [boots, setBoots] = useState<BootTimes[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    void TauriService.gameMemory(paths).then((m) => !cancelled && setMemory(m));
    void TauriService.bootHistory(paths).then((b) => !cancelled && setBoots(b)).catch(() => !cancelled && setBoots([]));
    return () => {
      cancelled = true;
    };
  }, [paths]);
  return { memory, boots };
}

const secs = (ms: number) => `${(ms / 1000).toFixed(0)} s`;
const gb = (mb: number) => `${(mb / 1024).toFixed(1)} GB`;

/** What the game screen a process is on says in one word. */
const gameWhere = (p: MpTestProcess, t: (k: string, o?: Record<string, unknown>) => string) =>
  p.screen && p.screen !== 'launching' && p.screen !== 'menu' ? t(`servers.mpTest.screen.${p.screen}`, { defaultValue: p.screen }) : t(`servers.mpTest.state.${p.state}`, { defaultValue: p.state });

export const RunningLines: React.FC<{
  paths: StudioPathsUI;
  onOpen: (section: DiagSection) => void;
}> = ({ paths, onOpen }) => {
  const { t } = useTranslation();
  const procs = useProcesses(paths, 4000);
  const { memory } = useGameFacts(paths);
  const games = procs?.processes.filter((p) => p.role === 'player') ?? [];
  const servers = procs?.processes.filter((p) => p.role === 'server') ?? [];
  const oom = memory?.out_of_memory.length ?? 0;

  const gameLine = games.length > 0
    ? [t('diag.home.game.running', { where: gameWhere(games[0], t), ram: gb(games[0].ram_mb) }), oom > 0 ? t('diag.home.game.oom', { count: oom }) : null].filter(Boolean).join(' · ')
    : oom > 0 ? t('diag.home.game.oom', { count: oom }) : null;
  const serverLine = servers.length > 0
    ? [t('diag.home.server.running', { name: servers[0].name, state: t(`servers.mpTest.state.${servers[0].state}`, { defaultValue: servers[0].state }), ram: gb(servers[0].ram_mb) }), t('diag.home.server.sub', { errors: servers[0].errors })].join(' · ')
    : null;

  const line = (section: DiagSection, Icon: React.ElementType, text: string, warn: boolean) => (
    <button
      key={section}
      type="button"
      data-object="running-line"
      onClick={() => onOpen(section)}
      className={`pz-quiet pz-card pz-card-s group flex items-center gap-2 border border-line-soft bg-surface-base/50 px-3 py-1.5 text-left text-[11.5px] cursor-pointer hover:brightness-125 transition ${warn ? 'text-warn-300' : 'text-ink-3'}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span className="font-bold text-ink-2">{t(`diag.sections.${section}`)}</span>
      <span className="flex-1 min-w-0 truncate">{text}</span>
      <ArrowRight className="w-3 h-3 shrink-0 text-ink-4 group-hover:text-ink-2" aria-hidden="true" />
    </button>
  );

  if (!gameLine && !serverLine) return null;
  return (
    <div className="flex flex-col gap-1.5">
      {gameLine && line('game', Gamepad2, gameLine, oom > 0)}
      {serverLine && line('server', Server, serverLine, (servers[0]?.errors ?? 0) > 0)}
    </div>
  );
};

export const LearnedLine: React.FC<{ paths: StudioPathsUI; report: HealthReport | null; short?: boolean; ruleIds?: boolean; diary?: React.ReactNode }> = ({ paths, report, short = false, ruleIds = false, diary }) => {
  const { t } = useTranslation();
  const [learned, setLearned] = useState<LearnedSummary | null>(null);
  useEffect(() => {
    let live = true;
    void TauriService.learnedSummary(paths).then((s) => live && setLearned(s));
    return () => {
      live = false;
    };
  }, [paths, report]);
  const learnedOpen = report?.issues.filter((i) => i.code === 'learned_issue').length ?? 0;
  const learnedClosed = learned?.issues.filter((i) => i.closed).length ?? 0;
  const codes = [...new Set((learned?.issues ?? []).filter((i) => !i.closed).map((i) => i.code))];
  if (short) {
    if (!learned || learned.sessions_on_build === 0) return null;
    return (
      <div data-object="learned-line" className="pz-quiet pz-card pz-card-s flex items-center gap-2 border border-line-soft bg-surface-base/50 px-3 py-1.5 text-[11.5px] text-ink-3 truncate">
        <Brain className="w-4 h-4 shrink-0 text-ink-4" aria-hidden="true" />
        <span className="truncate">
          {t('diag.home.learned.line', { count: learned.sessions_on_build, build: learned.build })}{' '}
          {learnedOpen > 0 ? t('diag.home.learned.open', { count: learnedOpen }) : t('diag.home.learned.noOpen')}
        </span>
      </div>
    );
  }
  if (!learned && !diary) return null;
  return (
    <section data-object="learned" className="flex flex-col gap-2">
      {learned && (
        <div className="pz-body pz-note pz-surface-paper flex items-start gap-2 rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-2 text-[11.5px] text-slate-300 leading-relaxed">
          <Brain className="w-4 h-4 mt-0.5 shrink-0 text-violet-300" aria-hidden="true" />
          <span>
            {learned.sessions_on_build > 0
              ? t('diag.home.learned.line', { count: learned.sessions_on_build, build: learned.build })
              : t('diag.home.learned.none')}{' '}
            {learned.sessions_on_build > 0 &&
              (learnedOpen > 0 ? t('diag.home.learned.open', { count: learnedOpen }) : t('diag.home.learned.noOpen'))}{' '}
            {learnedClosed > 0 && t('diag.home.learned.closed', { count: learnedClosed })}{' '}
            <span className="text-slate-500">{t('diag.home.learned.how')}</span>
            {ruleIds && codes.length > 0 && <span className="pz-mono block font-mono text-[10px] text-ink-5">{codes.join(' · ')}</span>}
          </span>
        </div>
      )}
      {diary}
    </section>
  );
};

/**
 * The game as it runs now: the PC's memory meter, and a card per game open (memory against its
 * Java limit, CPU, the screen it is on, what its log says). Closed: what is known from last time.
 */
export const GameLivePanel: React.FC<{ paths: StudioPathsUI }> = ({ paths }) => {
  const { t } = useTranslation();
  const procs = useProcesses(paths);
  const { memory, boots } = useGameFacts(paths);
  const games = procs?.processes.filter((p) => p.role === 'player') ?? [];
  return (
    <div className="pz-grid pz-live-grid">
      <ResourceMeter paths={paths} />
      {!procs && (
        <span className="pz-quiet flex items-center gap-1.5 text-[11px] text-slate-500">
          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> {t('diag.live.reading')}
        </span>
      )}
      {procs && games.length === 0 && (
        <Panel className="p-4 flex flex-col gap-2 text-xs">
          <div className="font-bold text-slate-200">{t('diag.live.gameClosed')}</div>
          <div className="text-slate-400">{t('diag.live.gameClosedHint')}</div>
          <dl className="grid grid-cols-[minmax(0,40%)_minmax(0,1fr)] gap-x-3 gap-y-1 text-[11.5px] mt-1">
            {boots?.[0] && (
              <>
                <dt className="text-slate-500">{t('diag.live.lastBoot')}</dt>
                <dd className="text-slate-200">{t('diag.live.lastBootValue', { time: secs(boots[0].total_ms), mods: boots[0].mods })}</dd>
              </>
            )}
            {memory?.current_mb != null && (
              <>
                <dt className="text-slate-500">{t('diag.live.limit')}</dt>
                <dd className="text-slate-200">{gb(memory.current_mb)}</dd>
              </>
            )}
            {memory && (
              <>
                <dt className="text-slate-500">{t('diag.live.oom')}</dt>
                <dd className={memory.out_of_memory.length > 0 ? 'text-amber-300 font-bold' : 'text-slate-200'}>
                  {memory.out_of_memory.length > 0 ? t('diag.live.oomCount', { count: memory.out_of_memory.length }) : t('diag.live.none')}
                </dd>
                {isWindows && <>
                <dt className="text-slate-500">{t('diag.live.windowsLow')}</dt>
                <dd className={memory.windows_low_memory.length > 0 ? 'text-amber-300 font-bold' : 'text-slate-200'}>
                  {memory.windows_low_memory.length > 0 ? t('diag.live.windowsLowCount', { count: memory.windows_low_memory.length }) : t('diag.live.none')}
                </dd>
                </>}
              </>
            )}
          </dl>
        </Panel>
      )}
      {games.length > 0 && (
        <div className="grid gap-3">
          {games.map((p) => (
            <ProcessCard key={p.pid} paths={paths} p={p} testPlayer={false} />
          ))}
        </div>
      )}
    </div>
  );
};

/**
 * The server as it runs now on this PC: a card per server process (memory, CPU, started or not,
 * what its log says) and, during a multiplayer test, its games. A server joined elsewhere cannot be
 * measured from here, and the page says so.
 */
export const ServerLivePanel: React.FC<{ paths: StudioPathsUI; onGoServers?: () => void }> = ({ paths, onGoServers }) => {
  const { t } = useTranslation();
  const procs = useProcesses(paths);
  const servers = procs?.processes.filter((p) => p.role === 'server') ?? [];
  const testRunning = !!procs?.phase && procs.phase !== 'stopped' && servers.length > 0;
  const testGames = testRunning ? procs!.processes.filter((p) => p.role === 'player') : [];
  return (
    <div className="flex flex-col gap-3">
      {!procs && (
        <span className="pz-quiet flex items-center gap-1.5 text-[11px] text-slate-500">
          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> {t('diag.live.reading')}
        </span>
      )}
      {procs && servers.length === 0 && (
        <Panel className="p-4 flex flex-col gap-2 text-xs">
          <div className="font-bold text-slate-200">{t('diag.server.none')}</div>
          <div className="text-slate-400">{t('diag.server.noneHint')}</div>
          {onGoServers && (
            <button data-tone="go" type="button" onClick={onGoServers} className="pz-btn pz-btn-primary pz-go-s self-start mt-1 flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-sky-700 hover:bg-sky-600 text-white cursor-pointer">
              <Server className="w-3.5 h-3.5" aria-hidden="true" /> {t('diag.server.goServers')}
            </button>
          )}
        </Panel>
      )}
      {servers.length > 0 && (
        <div className="grid gap-3 lg:grid-cols-2">
          {servers.map((p) => (
            <ProcessCard key={p.pid} paths={paths} p={p} />
          ))}
        </div>
      )}
      {testGames.length > 0 && (
        <>
          <div className="pz-label text-[11px] font-bold uppercase tracking-wider text-slate-400 mt-1">{t('diag.server.testGames')}</div>
          <div className="grid gap-3 lg:grid-cols-2">
            {testGames.map((p) => (
              <ProcessCard key={p.pid} paths={paths} p={p} />
            ))}
          </div>
        </>
      )}
      <div className="pz-quiet flex items-start gap-2 text-[11px] text-slate-500">
        <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
        {t('diag.server.remoteNote')}
      </div>
    </div>
  );
};
