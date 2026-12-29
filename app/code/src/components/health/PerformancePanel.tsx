import React, { useCallback, useEffect, useState } from 'react';
import { Gauge, Loader2, Play } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import i18next from 'i18next';
import { invoke } from '@tauri-apps/api/core';
import { useChangeRevision } from '../../services/changes';
import { ModInfo } from '../../types';
import { StudioPathsUI } from '../settings/SettingsModule';
import { Panel } from '../../theme/ui';
import { TauriService } from '../../services/tauri';
import { ask } from '../common/ask';
import { formatBytes } from '../../utils/bytes';
import { useUiMode } from '../../hooks/useUiMode';
import {
  changeWords,
  fps,
  PerfMeasurement,
  PerfProfile,
  PerformanceView,
  profileLine,
  refusal,
  shownProfiles,
  suggestionAction,
  trendWords,
  VanillaPlan,
  vanillaProgress,
  verdictWords,
  Words,
} from '../../utils/performance';

const perfApi = {
  view: (paths: StudioPathsUI) => invoke<PerformanceView>('performance_view_cmd', { paths }),
  plan: (paths: StudioPathsUI) => invoke<VanillaPlan>('performance_vanilla_plan_cmd', { paths }),
  startVanilla: (paths: StudioPathsUI) => invoke<number>('performance_vanilla_start_cmd', { paths }),
};

const day = (secs: number) => new Date(secs * 1000).toLocaleDateString(i18next.language, { dateStyle: 'medium' });
const when = (secs: number) => new Date(secs * 1000).toLocaleString(i18next.language, { dateStyle: 'medium', timeStyle: 'short' });
const VERDICT_TONE: Record<string, string> = { close: 'text-emerald-300', slower: 'text-amber-300', much_slower: 'text-red-300' };

interface PerformancePanelProps {
  paths: StudioPathsUI;
  mods: ModInfo[];
  /** The mod list changed on disk (the profiler went in). */
  onModsChanged: () => void;
}

/**
 * How the game runs with the player's mods, set against the game alone on this PC. Each session
 * with a few minutes in a game is measured by itself (crate::performance); the game alone is
 * measured once, when the player asks, in a test folder of its own. One suggestion at a time:
 * Simple shows it with the active profile's line, Complete every profile and the history.
 */
export const PerformancePanel: React.FC<PerformancePanelProps> = ({ paths, mods, onModsChanged }) => {
  const { t } = useTranslation();
  const simple = useUiMode()[0] === 'simple';
  const changeRev = useChangeRevision(['mods', 'profiles']);
  const [view, setView] = useState<PerformanceView | null>(null);
  const [plan, setPlan] = useState<VanillaPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [showVanilla, setShowVanilla] = useState(false);

  const nameOf = (id: string) => mods.find((m) => m.mod_id === id)?.name ?? id;
  const say = (w: Words) => t(w.key, w.params ?? {});

  const load = useCallback(async () => {
    const [v, p] = await Promise.all([perfApi.view(paths).catch(() => null), perfApi.plan(paths).catch(() => null)]);
    setView(v);
    setPlan(p);
  }, [paths]);

  useEffect(() => {
    void load();
  }, [load, changeRev]);

  // While a game is measured, its minutes move; otherwise nothing changes by itself.
  const measuring = !!view?.current || !!plan?.game_running;
  useEffect(() => {
    if (!measuring) return;
    const timer = window.setInterval(() => void load(), 10000);
    return () => window.clearInterval(timer);
  }, [measuring, load]);

  const startVanilla = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await perfApi.startVanilla(paths);
      setNotice({ ok: true, text: t('perf.vanilla.started') });
      void load();
    } catch (err) {
      const r = refusal(err);
      setNotice({ ok: false, text: r.code === 'game_running' ? t('perf.vanilla.closeGame') : r.words });
    } finally {
      setBusy(false);
    }
  };

  const profilerOn = async () => {
    if (!(await ask(t('gameTime.confirmOn')))) return;
    setBusy(true);
    try {
      await TauriService.setProfiler(paths, true);
      onModsChanged();
      setNotice({ ok: true, text: t('perf.profilerOnDone') });
    } catch {
      // Already shown by TauriService.
    } finally {
      setBusy(false);
    }
  };

  if (!view) return null;
  const base = view.baseline;
  const suggestion = view.suggestion;
  const action = suggestionAction(suggestion?.code);
  const progress = vanillaProgress(view.current, view.min_minutes);
  const vanillaOpen = action === 'measure_vanilla' || showVanilla || !!progress;
  const focus = view.profiles.find((p) => p.profile_id === (suggestion?.profile_id ?? '')) ?? view.profiles.find((p) => p.active) ?? view.profiles[0];

  const suggestionText = (): string => {
    if (!suggestion) return '';
    const name = focus?.profile_name ?? t('perf.yourList');
    switch (suggestion.code) {
      case 'remeasure':
        return t('perf.suggest.remeasure', { base: base?.build ?? '?', now: focus?.latest.build ?? '?' });
      case 'top_mod': {
        const top = focus?.latest.top_mods.find((m) => m.mod_id === suggestion.mod_id);
        return t('perf.suggest.top_mod', { name, mod: suggestion.mod_name ?? nameOf(suggestion.mod_id ?? ''), ms: top ? top.ms_per_s.toFixed(1) : '?' });
      }
      case 'trend':
        return t('perf.suggest.trend', { name, date: focus?.trend ? day(focus.trend.since) : '' });
      default:
        return t(`perf.suggest.${suggestion.code}`, { name });
    }
  };

  function intervalText(s: PerfMeasurement) {
    const p95 = s.interval_p95_upper_ms;
    return [
      s.metric_version !== 2 ? t('perf.previous') : s.mode ? t(`perf.mode.${s.mode}`, {defaultValue:s.mode}) : '',
      p95 != null ? `P95 ≤ ${p95} ms` : s.frame_p95_ms != null ? `P95 (max) ${s.frame_p95_ms} ms` : '',
      s.worst_ms != null ? `max ${s.worst_ms} ms` : '',
      s.gap_ms ? t('perf.gap', {ms:s.gap_ms}) : '',
    ].filter(Boolean).join(' · ');
  }

  const numbers = (s: PerfMeasurement) => (
    <div className="pz-quiet flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-slate-400">
      <span>{t('perf.n.fps', { median: fps(s.fps_median), low: fps(s.fps_low) })}</span>
      <span>{intervalText(s)}</span>
      {s.heap_peak_mb !== null && <span>{t('perf.n.heap', { mb: s.heap_peak_mb })}</span>}
      {s.ram_peak_mb !== null && <span>{t('perf.n.ram', { mb: s.ram_peak_mb })}</span>}
      {s.load_menu_secs !== null && <span>{t('perf.n.loadMenu', { s: Math.round(s.load_menu_secs) })}</span>}
      {s.load_game_secs !== null && <span>{t('perf.n.loadGame', { s: s.load_game_secs })}</span>}
      <span>{t('perf.n.measured', { minutes: Math.round(s.minutes), when: when(s.session), build: s.build || '?' })}</span>
    </div>
  );

  const profileCard = (p: PerfProfile) => {
    const verdict = verdictWords(p.vs_baseline);
    return (
      <div key={p.profile_id || 'none'} className="pz-card flex flex-col gap-1.5 border border-slate-800 bg-slate-950/40 px-3 py-2.5">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs">
          <span className="text-sm font-bold text-slate-100">{say(profileLine(p, p.vs_baseline?.same_build ? base : null))}</span>
          {verdict && p.vs_baseline && <span className={VERDICT_TONE[p.vs_baseline.verdict]}>{say(verdict)}</span>}
          {!simple && <span className="text-slate-500">{t('perf.modsOn', { count: p.latest.mods_on })}</span>}
        </div>
        {!simple && numbers(p.latest)}
        {base && !p.vs_baseline?.same_build && <div className="text-[11px] text-amber-300/80">{t('perf.suggest.inconclusive')}</div>}
        {p.trend && (
          <div className="pz-body text-xs text-slate-300">
            <div>{say(trendWords(p.trend, day(p.trend.since)))}</div>
            {p.trend.changes.length > 0 ? (
              <>
                <div className="text-slate-400 mt-0.5">{t('perf.whatChanged')}</div>
                <ul className="list-disc ml-5 text-slate-300">
                  {p.trend.changes.slice(0, simple ? 3 : 8).map((c, i) => (
                    <li key={i}>{say(changeWords(c, nameOf))}</li>
                  ))}
                  {p.trend.more > 0 && <li className="text-slate-500">{t('perf.moreChanges', { count: p.trend.more })}</li>}
                </ul>
                <div className="pz-quiet text-[11px] text-slate-500">{t('perf.notTheCause')}</div>
              </>
            ) : (
              <div className="text-slate-400">{t('perf.nothingChanged')}</div>
            )}
          </div>
        )}
        {p.latest.profiler && p.latest.top_mods.length > 0 && (
          <div className="text-xs">
            <div className="text-slate-400">{t('perf.topMods')}</div>
            <ol className="ml-5 list-decimal text-slate-300">
              {p.latest.top_mods.slice(0, simple ? 3 : 5).map((m, i) => (
                <li key={i}>{t('perf.topMod', { name: m.mod_id ? nameOf(m.mod_id) : m.name || t('perf.theGame'), ms: m.ms_per_s.toFixed(1) })}</li>
              ))}
            </ol>
          </div>
        )}
      </div>
    );
  };

  return (
    <Panel as="section" className="flex flex-col gap-4 p-5">
      <div className="flex items-start gap-3">
        <Gauge className="w-5 h-5 text-sky-400 mt-0.5" aria-hidden="true" />
        <div>
          <h2 className="pz-section-title text-sm font-bold text-slate-100">{t('perf.title')}</h2>
          <p className="pz-quiet text-xs text-slate-400 max-w-2xl">{t('perf.blurb', { min: view.min_minutes })}</p>
        </div>
      </div>

      {suggestion && action !== 'measure_vanilla' && (
        <div className="pz-card-flat flex flex-wrap items-center gap-3 border border-sky-800/60 bg-sky-950/30 px-3 py-2 text-xs text-sky-100">
          <span className="flex-1 min-w-[16rem]">{suggestionText()}</span>
          {action === 'profiler' && (
            <button data-tone="go"
              type="button"
              onClick={() => void profilerOn()}
              disabled={busy || !!plan?.game_running}
              className="pz-btn pz-btn-primary pz-go-s flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              {t('perf.profilerOn')}
            </button>
          )}
        </div>
      )}

      <div className="flex flex-col gap-1">
        <div className="text-xs font-bold text-slate-300">{t('perf.gameAlone')}</div>
        {base ? (
          <>
            <div className="text-sm text-slate-100">{day(base.session)} · {t('monitor.live.fpsValue',{fps:fps(base.fps_median)})} · {intervalText(base)}</div>
            {!simple && numbers(base)}
          </>
        ) : (
          <div className="pz-quiet text-xs text-slate-400">{t('perf.notMeasured')}</div>
        )}
      </div>

      {vanillaOpen ? (
        <div className="pz-body pz-card-flat flex flex-col gap-2 border border-emerald-800/50 bg-emerald-950/20 px-3 py-3 text-xs text-slate-200">
          {suggestion?.code === 'remeasure' && <div className="text-amber-200">{suggestionText()}</div>}
          <div className="font-bold text-emerald-200">{t('perf.vanilla.title')}</div>
          <p><span className="font-semibold">{t('perf.vanilla.whyLabel')}</span> {t('perf.vanilla.why')}</p>
          <p>
            <span className="font-semibold">{t('perf.vanilla.whatLabel')}</span> {t('perf.vanilla.what', { dir: plan?.dir ?? '' })}
            {plan?.prepared && plan.size_now > 0 && <> {t('perf.vanilla.size', { size: formatBytes(plan.size_now) })}</>}
          </p>
          <p><span className="font-semibold">{t('perf.vanilla.howLabel')}</span> {t('perf.vanilla.how', { min: view.min_minutes })}</p>
          {progress ? (
            <div className="text-emerald-200 font-semibold">{say(progress)}</div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button data-tone="good"
                type="button"
                onClick={() => void startVanilla()}
                disabled={busy || !!plan?.game_running || !!plan?.problem}
                className="pz-btn pz-btn-primary pz-go-s flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
                {t('perf.vanilla.start')}
              </button>
              {plan?.game_running && <span className="text-amber-300">{t('perf.vanilla.closeGame')}</span>}
              {plan?.problem && <span className="text-red-300">{refusal(plan.problem).words}</span>}
            </div>
          )}
        </div>
      ) : (
        !simple &&
        base && (
          <button type="button" onClick={() => setShowVanilla(true)} className="self-start text-[11px] text-slate-400 hover:text-slate-200 underline cursor-pointer">
            {t('perf.vanilla.again')}
          </button>
        )
      )}

      {notice && <div className={`text-xs ${notice.ok ? 'text-emerald-300' : 'text-red-300'}`}>{notice.text}</div>}

      {view.profiles.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="text-xs font-bold text-slate-300">{simple ? t('perf.thisProfile') : t('perf.yourProfiles')}</div>
          {shownProfiles(view, simple).map(profileCard)}
        </div>
      )}

      {!simple && view.history.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer text-slate-400 hover:text-slate-200">{t('perf.history', { count: view.history.length })}</summary>
          <table className="mt-2 w-full text-[11px] text-slate-300">
            <thead className="text-slate-500 text-left">
              <tr>
                <th className="pr-3 font-normal">{t('perf.col.when')}</th>
                <th className="pr-3 font-normal">{t('perf.col.what')}</th>
                <th className="pr-3 font-normal">{t('perf.col.mods')}</th>
                <th className="pr-3 font-normal">{t('perf.col.fps')}</th>
                <th className="pr-3 font-normal">{t('perf.col.frames')}</th>
                <th className="pr-3 font-normal">{t('perf.col.minutes')}</th>
              </tr>
            </thead>
            <tbody>
              {view.history.slice(0, 20).map((s) => (
                <tr key={s.session} className="border-t border-slate-800/60">
                  <td className="pr-3 py-0.5">{when(s.session)}</td>
                  <td className="pr-3">{s.vanilla ? t('perf.gameAlone') : s.profile_name ?? t('perf.yourList')}</td>
                  <td className="pr-3">{s.mods_on}</td>
                  <td className="pr-3">{`${fps(s.fps_median)} / ${fps(s.fps_low)}`}</td>
                  <td className="pr-3">{intervalText(s)}</td>
                  <td className="pr-3">{Math.round(s.minutes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </Panel>
  );
};
