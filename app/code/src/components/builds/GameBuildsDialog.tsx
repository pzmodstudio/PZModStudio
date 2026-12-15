import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Layers } from 'lucide-react';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { useGameBuilds } from './useGameBuilds';
import { OPEN_EVENT, choiceLabel, isStable, partToShow, problemText } from './gameBuilds';
import { FreezePanel } from './FreezePanel';
import { SwitchGuide } from './SwitchGuide';
import { DataFolderPanel } from './DataFolderPanel';
import { ReadinessPanel } from './ReadinessPanel';
import { SteamcmdPanel } from './SteamcmdPanel';
import { foreignNotice } from './judged';
import { useDeveloper } from '../../hooks/useDeveloper';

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
