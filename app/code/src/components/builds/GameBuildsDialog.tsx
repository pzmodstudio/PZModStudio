import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Layers, ArrowRightLeft, Check, ArrowLeft, Snowflake, HardDrive, FlaskConical, Terminal } from 'lucide-react';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { Button } from '../../theme/ui';
import { BuildsApi } from './buildsApi';
import { useGameBuilds } from './useGameBuilds';
import { GameBuildsView, OPEN_EVENT, choiceLabel, isStable, partToShow, preReleaseBranch, problemText, switchStage } from './gameBuilds';
import { formatBytes } from '../../utils/bytes';
import { FreezePanel } from './FreezePanel';
import { FrozenSessions } from './FrozenSessions';
import { listen } from '@tauri-apps/api/event';
import { buildGoals, buildPage, keepSteps, testSteps, type BuildStep } from './buildGoals';
import { openGameBuilds } from './gameBuilds';
import { DataFolderPanel } from './DataFolderPanel';
import { ReadinessPanel } from './ReadinessPanel';
import { SteamcmdPanel } from './SteamcmdPanel';
import { foreignNotice } from './judged';
import { useDeveloper } from '../../hooks/useDeveloper';
import { BuildImpact } from './BuildImpact';
import { UpdateProtection } from './UpdateProtection';

const SwitchGuide: React.FC<{ view: GameBuildsView }> = ({ view }) => {
  const { t } = useTranslation();
  const pre = preReleaseBranch(view.branches) ?? 'pre-release';
  const onPre = !isStable(view.steam?.mounted_branch ?? 'public');
  const wanted = onPre ? 'public' : pre;
  const st = switchStage(view.steam, wanted);
  const hasFrozenStable = view.frozen.some((f) => isStable(f.branch));
  const s = view.steam;
  const pick = onPre ? t('builds.switch.none') : pre;
  return (
    <section className="flex flex-col gap-2">
      <h4 className="text-xs font-bold text-ink-1 flex items-center gap-1.5"><ArrowRightLeft className="w-3.5 h-3.5 text-warn-300" aria-hidden="true" /> {onPre ? t('builds.switch.backTitle') : t('builds.switch.title', { branch: pre })}</h4>
      {!view.branches.length && <p className="pz-quiet text-[11px] text-ink-3">{t('builds.switch.namesUnknown')}</p>}
      <ol className="pz-body list-decimal pl-5 flex flex-col gap-1 text-[11px] text-ink-2 leading-relaxed">
        {!onPre && (
          <li>
            {hasFrozenStable ? <span className="text-good-300"><Check className="inline w-3 h-3" aria-hidden="true" /> {t('builds.switch.frozenOk')}</span> : <span className="text-warn-300">{t('builds.switch.freezeFirst')}</span>}
          </li>
        )}
        <li>
          {t('builds.switch.openSteam')}{' '}
          {view.steam_exe && <Button size="sm" onClick={() => void BuildsApi.openSteam()}>{t('builds.switch.openSteamButton')}</Button>}
        </li>
        <li>{t('builds.switch.properties')}</li>
        <li>{t('builds.switch.pick', { branch: pick })}</li>
        <li>
          {st.stage === 'not_chosen' && t('builds.switch.waiting')}
          {st.stage === 'downloading' && (st.percent != null
            ? t('builds.switch.downloading', { percent: st.percent, size: formatBytes(s?.bytes_to_download) })
            : t('builds.switch.downloadingNoSize'))}
          {st.stage === 'done' && <span className="text-good-300">{onPre ? t('builds.switch.doneStable') : t('builds.switch.donePre', { version: view.installed_version ?? '' })}</span>}
        </li>
      </ol>
      {s && <p className="text-[10px] text-ink-4 font-mono">{t('builds.switch.record', { chosen: s.chosen_branch, mounted: s.mounted_branch, build: s.build_id ?? '?' })}</p>}
    </section>
  );
};

/** Stable and pre-release side by side, in one window: opened from the Play menu and the Hub. */
export const GameBuildsDialog: React.FC<{ paths: StudioPathsUI }> = ({ paths }) => {
  const { t, i18n } = useTranslation();
  const labels = buildGoals(i18n.language);
  const [visited, setVisited] = useState<string[]>([]);
  const [section, setSection] = useState<string | null>(null);
  useEffect(() => {
    const off = listen('pz:copy-active', () => openGameBuilds('sessions'));
    return () => { void off.then(stop => stop()); };
  }, []);
  const { view, read } = useGameBuilds(paths, section !== null, 15000, 2000);
  const body = useRef<HTMLDivElement>(null);
  const developer = useDeveloper();
  /** Each opening counts once: the part asked for is brought into view then, never on a poll. */
  const [opened, setOpened] = useState(0);
  const shownAt = useRef(0);

  useEffect(() => {
    const open = (e: Event) => {
      const next = String((e as CustomEvent<string>).detail ?? '') || 'overview';
      setVisited((old) => old.includes(next) ? old : [...old, next]);
      setSection(next);
      setOpened((n) => n + 1);
    };
    window.addEventListener(OPEN_EVENT, open);
    return () => window.removeEventListener(OPEN_EVENT, open);
  }, []);
  // Esc closes it like every other window of the Studio (a field or menu inside that takes Esc first wins).
  useEffect(() => {
    if (section === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) { setSection(null); setVisited([]); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [section]);
  // A copy in progress re-reads the builds every 2 s: scrolling to the part on each read sent the
  // player back there while they read further down.
  useEffect(() => {
    const part = partToShow(section, !!view, opened, shownAt.current);
    if (!part) return;
    shownAt.current = opened;
    if (body.current) body.current.scrollTop = 0;
  }, [section, view, opened]);

  if (section === null) return null;
  const close = () => { setSection(null); setVisited([]); };
  const onPre = view?.steam && !isStable(view.steam.mounted_branch);
  const page = buildPage(section, developer);
  const summary = page === 'overview';
  const layout = 'pz-btn pz-pill-s inline-flex items-center gap-1.5 px-3 py-2 text-xs text-ink-2 border border-line-soft hover:bg-surface-hi cursor-pointer';
  const steps = (items: readonly BuildStep[]) => (
    <div className="flex flex-wrap gap-2">
      {items.map((id, index) => (
        <button key={id} type="button" data-tone={page === id ? 'look' : 'neutral'} data-build-target={id}
          aria-current={page === id ? 'step' : undefined} onClick={() => openGameBuilds(id)}
          className={layout + (page === id ? ' font-bold bg-surface-hi border-line-hi' : '')}>
          <span className="pz-stamp-s border border-line-hi w-5 h-5 flex items-center justify-center text-[11px]">{index + 1}</span>
          {id === 'switch' && onPre ? t('builds.switch.backTitle') : labels[id]}
        </button>
      ))}
    </div>
  );
  const activeSteps = keepSteps.some((step) => step === page) ? keepSteps : testSteps.some((step) => step === page) ? testSteps : null;
  const showSpace = page === 'space' || page === 'sessions';
  const frozen = view?.frozen.length ?? 0;
  const foreign = onPre ? foreignNotice(view?.steam_foreign ?? [], t) : null;
  return (
    <div className="pz-dialog-backdrop fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={close}>
      <div role="dialog" aria-modal="true" aria-label={t('builds.title')} data-tone="neutral" data-build-page={page}
        className="pz-dialog pz-dialog-s bg-surface-up border border-line-soft shadow-2xl w-full max-w-3xl p-5 flex flex-col gap-3 max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 shrink-0">
          <div>
            <h3 className="pz-dialog-title text-sm font-bold text-ink-1 flex items-center gap-2"><Layers className="w-4 h-4 text-good-300" aria-hidden="true" /> {t('builds.title')}</h3>
            {view && (
              <div className="flex gap-2 items-center flex-wrap text-xs text-ink-2 mt-1.5">
                <strong>{view.steam
                  ? t(onPre ? 'builds.now.steamPre' : 'builds.now.steamStable', { version: view.installed_version ?? '?', branch: view.steam.mounted_branch })
                  : t('builds.now.noSteam')}</strong>
                {frozen > 0 && <button type="button" data-tone="neutral" className="text-info hover:underline cursor-pointer" onClick={() => openGameBuilds('freeze')}>{labels.copies} ({frozen})</button>}
              </div>
            )}
          </div>
          <button type="button" onClick={close} className="text-ink-3 hover:text-ink-1 p-1 cursor-pointer" aria-label={t('builds.close')}>
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        {!view && <p role="status" className="pz-quiet text-xs text-ink-3">{t('builds.reading')}</p>}
        {view && (
          <div ref={body} className="min-h-0 overflow-y-auto pr-1 space-y-3 text-xs text-ink-2">
            <nav aria-label={t('builds.title')} className="flex flex-wrap gap-2 items-center border-y border-line-soft py-2">
              {!summary && <button type="button" data-tone="neutral" className={layout} onClick={() => openGameBuilds('overview')}><ArrowLeft size={14} aria-hidden="true" />{labels.overview}</button>}
              {page !== 'space' && <button type="button" data-tone="neutral" data-build-target="space" className={layout} onClick={() => openGameBuilds('space')}><HardDrive size={14} aria-hidden="true" />{t('fz.space')}</button>}
              {developer && page !== 'steamcmd' && <button type="button" data-tone="neutral" data-build-target="steamcmd" className={layout} onClick={() => openGameBuilds('steamcmd')}><Terminal size={14} aria-hidden="true" />SteamCMD</button>}
              {view.freeze?.running && page !== 'freeze' && <button type="button" className="ml-auto text-info hover:underline cursor-pointer" onClick={() => openGameBuilds('freeze')}>{t('builds.freeze.copying', { version: view.freeze.version, done: view.freeze.files_done, total: view.freeze.files_total })}</button>}
            </nav>
            {foreign && <p className="text-warn-300">{foreign}</p>}
            {view.last_launch?.state === 'wrong' && <p className="text-bad break-all">{t('builds.launch.wrong', { seen: view.last_launch.seen ?? '?', expected: view.last_launch.expected_dir })}</p>}
            {summary && <section data-part="overview" className="space-y-3">
              <UpdateProtection view={view}/>
              {developer && view.frozen.length > 0 && <BuildImpact key={JSON.stringify([view.game_dir, view.installed_version, view.steam?.build_id, view.frozen.map(f => [f.dir, f.frozen_at])])} view={view} />}
              <div className="pz-card pz-card-s bg-surface-base border border-line-soft p-3 space-y-2">
                <h4 className="font-bold text-ink-1 flex items-center gap-2"><Snowflake size={16} className="text-info" aria-hidden="true" />{labels.preserve}</h4>
                <p className="text-ink-3">{t('fz.intro')}</p>
                {steps(keepSteps)}
              </div>
              <div className="pz-card pz-card-s bg-surface-base border border-line-soft p-3 space-y-2">
                <h4 className="font-bold text-ink-1 flex items-center gap-2"><FlaskConical size={16} className="text-warn-300" aria-hidden="true" />{labels.preview}</h4>
                {!onPre && !view.frozen.some((f) => isStable(f.branch)) && <p className="text-warn-300">{labels.first}</p>}
                {steps(testSteps)}
              </div>
              <details className="space-y-2" open={view.choices.some((c) => !!c.problem) || undefined}>
                <summary className="font-bold cursor-pointer">{labels.versions} ({view.choices.length})</summary>
                {view.choices.map((c) => (
                  <div key={c.key} className="border-l-2 border-line-hi pl-2">
                    <strong>{choiceLabel(c, t)}</strong>
                    <p className="text-ink-3 break-all">{c.data === 'normal' ? t('builds.data.normal') : t('builds.data.own', { dir: c.data_dir })}</p>
                    {c.problem && <p className="text-warn-300">{problemText(c.problem, t)}</p>}
                  </div>
                ))}
              </details>
              <details className="space-y-1">
                <summary className="font-bold cursor-pointer">{labels.help}</summary>
                <p className="text-ink-3 leading-relaxed">{t('builds.blurb')}</p>
              </details>
            </section>}
            {activeSteps && steps(activeSteps)}
            {(showSpace || visited.includes('sessions') || visited.includes('space')) && (
              <div hidden={!showSpace}><FrozenSessions paths={paths} view={view} section={page} close={close} /></div>
            )}
            {visited.includes('freeze') && <div hidden={page !== 'freeze'} data-part="freeze"><FreezePanel paths={paths} view={view} onChanged={() => void read()} /></div>}
            {page === 'switch' && <div data-part="switch"><SwitchGuide view={view} /></div>}
            {visited.includes('data') && <div hidden={page !== 'data'} data-part="data"><DataFolderPanel paths={paths} view={view} onChanged={() => void read()} /></div>}
            {visited.includes('ready') && <div hidden={page !== 'ready'} data-part="ready"><ReadinessPanel paths={paths} target={view.ready_to} /></div>}
            {developer && visited.includes('steamcmd') && <div hidden={page !== 'steamcmd'} data-part="steamcmd"><SteamcmdPanel paths={paths} view={view} onChanged={() => void read()} /></div>}
          </div>
        )}
      </div>
    </div>
  );
};
