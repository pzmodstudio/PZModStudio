import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Layers, ArrowRightLeft, Check } from 'lucide-react';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { Button } from '../../theme/ui';
import { BuildsApi } from './buildsApi';
import { useGameBuilds } from './useGameBuilds';
import { GameBuildsView, OPEN_EVENT, choiceLabel, isStable, partToShow, preReleaseBranch, problemText, switchStage } from './gameBuilds';
import { formatBytes } from '../../utils/bytes';
import { FreezePanel } from './FreezePanel';
import { DataFolderPanel } from './DataFolderPanel';
import { ReadinessPanel } from './ReadinessPanel';
import { SteamcmdPanel } from './SteamcmdPanel';
import { foreignNotice } from './judged';
import { useDeveloper } from '../../hooks/useDeveloper';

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
      <h4 className="text-xs font-bold text-slate-200 flex items-center gap-1.5"><ArrowRightLeft className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" /> {onPre ? t('builds.switch.backTitle') : t('builds.switch.title', { branch: pre })}</h4>
      {!view.branches.length && <p className="pz-quiet text-[11px] text-slate-400">{t('builds.switch.namesUnknown')}</p>}
      <ol className="pz-body list-decimal pl-5 flex flex-col gap-1 text-[11px] text-slate-300 leading-relaxed">
        {!onPre && (
          <li>
            {hasFrozenStable ? <span className="text-emerald-300"><Check className="inline w-3 h-3" aria-hidden="true" /> {t('builds.switch.frozenOk')}</span> : <span className="text-amber-300">{t('builds.switch.freezeFirst')}</span>}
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
          {st.stage === 'done' && <span className="text-emerald-300">{onPre ? t('builds.switch.doneStable') : t('builds.switch.donePre', { version: view.installed_version ?? '' })}</span>}
        </li>
      </ol>
      {s && <p className="text-[10px] text-slate-500 font-mono">{t('builds.switch.record', { chosen: s.chosen_branch, mounted: s.mounted_branch, build: s.build_id ?? '?' })}</p>}
    </section>
  );
};

/** Stable and pre-release side by side, in one window: opened from the Play menu and the Hub. */
export const GameBuildsDialog: React.FC<{ paths: StudioPathsUI }> = ({ paths }) => {
  const { t } = useTranslation();
  const [section, setSection] = useState<string | null>(null);
  const { view, read } = useGameBuilds(paths, section !== null, 15000, 2000);
  const body = useRef<HTMLDivElement>(null);
  const developer = useDeveloper();
  /** Each opening counts once: the part asked for is brought into view then, never on a poll. */
  const [opened, setOpened] = useState(0);
  const shownAt = useRef(0);

  useEffect(() => {
    const open = (e: Event) => {
      setSection(String((e as CustomEvent<string>).detail ?? ''));
      setOpened((n) => n + 1);
    };
    window.addEventListener(OPEN_EVENT, open);
    return () => window.removeEventListener(OPEN_EVENT, open);
  }, []);
  // Esc closes it like every other window of the Studio (a field or menu inside that takes Esc first wins).
  useEffect(() => {
    if (section === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) setSection(null);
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
    body.current?.querySelector(`[data-part="${part}"]`)?.scrollIntoView({ block: 'start' });
  }, [section, view, opened]);

  if (section === null) return null;
  const close = () => setSection(null);
  const onPre = view?.steam && !isStable(view.steam.mounted_branch);
  return (
    <div className="pz-dialog-backdrop fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-6" onClick={close}>
      <div role="dialog" aria-modal="true" aria-label={t('builds.title')} data-tone="neutral" className="pz-dialog pz-dialog-s bg-slate-900 border border-slate-700 shadow-2xl w-full max-w-2xl p-5 flex flex-col gap-3 max-h-[88vh]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="pz-dialog-title text-sm font-bold text-slate-100 flex items-center gap-2"><Layers className="w-4 h-4 text-emerald-300" aria-hidden="true" /> {t('builds.title')}</h3>
            <p className="pz-quiet text-[11px] text-slate-400 mt-1">{t('builds.blurb')}</p>
          </div>
          <button type="button" onClick={close} className="text-slate-500 hover:text-slate-300 p-1 cursor-pointer" aria-label={t('builds.close')}>
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        {!view && <p className="pz-quiet text-[11px] text-slate-500">{t('builds.reading')}</p>}
        {view && (
          <div ref={body} className="flex flex-col gap-4 overflow-y-auto pr-1">
            <section className="pz-body text-[11px] text-slate-300 flex flex-col gap-1">
              <p>
                {view.steam
                  ? t(onPre ? 'builds.now.steamPre' : 'builds.now.steamStable', { version: view.installed_version ?? '?', branch: view.steam.mounted_branch })
                  : t('builds.now.noSteam')}
              </p>
              {view.choices.map((c) => (
                <p key={c.key} className="text-slate-400">
                  • {choiceLabel(c, t)} — {c.data === 'normal' ? t('builds.data.normal') : t('builds.data.own', { dir: c.data_dir })}
                  {c.problem && <span className="text-amber-300"> ({problemText(c.problem, t)})</span>}
                </p>
              ))}
              {onPre && foreignNotice(view.steam_foreign ?? [], t) && <p className="text-amber-300">{foreignNotice(view.steam_foreign ?? [], t)}</p>}
              {view.last_launch?.state === 'wrong' && <p className="text-red-300">{t('builds.launch.wrong', { seen: view.last_launch.seen ?? '?', expected: view.last_launch.expected_dir })}</p>}
            </section>
            <div data-part="freeze"><FreezePanel paths={paths} view={view} onChanged={() => void read()} /></div>
            <div data-part="switch"><SwitchGuide view={view} /></div>
            <div data-part="data"><DataFolderPanel paths={paths} view={view} onChanged={() => void read()} /></div>
            <div data-part="ready"><ReadinessPanel paths={paths} target={view.ready_to} /></div>
            {developer && <div data-part="steamcmd"><SteamcmdPanel paths={paths} view={view} onChanged={() => void read()} /></div>}
          </div>
        )}
      </div>
    </div>
  );
};
