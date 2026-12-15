import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { ListChecks } from 'lucide-react';
import { Button } from '../../theme/ui';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { BuildsApi, errText } from './buildsApi';
import { ModReadiness, Readiness, problemCode, problemText, readinessGroups } from './gameBuilds';
import { ChipList, Clamp, Fold, ShortList } from '../common/Condensed';

const TONE: Record<string, string> = {
  blocked: 'text-red-300',
  taken_down: 'text-amber-300',
  ships_folder: 'text-emerald-300',
  unknown: 'text-slate-400',
  same: 'text-slate-300',
};

/** Why one mod is in its group, in words; `takes: false` leaves out the mods it takes down (drawn as chips). */
export const readyWhy = (m: ModReadiness, t: TFunction, takes = true): string => {
  switch (m.status) {
    case 'ships_folder': return t('builds.ready.why.ships', { folder: m.folder ?? '' });
    case 'blocked': return m.version_max ? t('builds.ready.why.max', { max: m.version_max }) + (takes && m.takes_down.length ? ' ' + t('builds.ready.why.takes', { names: m.takes_down.join(', ') }) : '') : t('builds.ready.why.noFolder');
    case 'taken_down': return t('builds.ready.why.by', { name: m.by ?? '?' });
    case 'unknown': return t(`builds.ready.why.${m.reason ?? 'off_now'}`);
    default: return t('builds.ready.why.same');
  }
};

/** "Ready for 42.23?": each active mod with the game's own folder rules for the pre-release. */
export const ReadinessPanel: React.FC<{ paths: StudioPathsUI; target: string | null }> = ({ paths, target }) => {
  const { t } = useTranslation();
  const [r, setR] = useState<Readiness | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [asked, setAsked] = useState(false);

  const run = useCallback(async (to: string | null) => {
    setError(null);
    try {
      setR(await BuildsApi.readiness(paths, to));
      setAsked(false);
    } catch (e) {
      const said = errText(e);
      setAsked(problemCode(said) === 'no_target');
      setError(problemText(said, t));
    }
  }, [paths, t]);
  useEffect(() => {
    void run(null);
  }, [run, target]);


  return (
    <section className="flex flex-col gap-2">
      <h4 className="text-xs font-bold text-slate-200 flex items-center gap-1.5"><ListChecks className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" /> {r ? t('builds.ready.title', { to: r.to }) : t('builds.ready.titleAny')}</h4>
      <Clamp className="text-[11px] text-slate-400 leading-relaxed">{t('builds.ready.blurb')}</Clamp>
      {asked && (
        <div className="flex items-center gap-2 text-[11px]">
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="42.23" className="pz-input pz-field px-2 py-1 w-24 text-xs" />
          <Button size="sm" onClick={() => void run(typed.trim() || null)} disabled={!/^\d+\.\d+/.test(typed.trim())}>{t('builds.ready.check')}</Button>
        </div>
      )}
      {error && <p className="text-[11px] text-amber-300">{error}</p>}
      {r && (
        <>
          {/* One line per group (state and number); the mods under it, the long ones folded. */}
          {readinessGroups(r).map((g) => (
            <div key={g.status} className="text-[11px] flex flex-col gap-1">
              <div className={`font-bold ${TONE[g.status]}`}>{t(`builds.ready.group.${g.status}`, { count: g.mods.length })}</div>
              {g.status === 'same' || g.status === 'ships_folder' ? (
                // Every mod here has the same reason (or only its folder's name): one line, then names.
                <div className="pl-4 flex flex-col gap-1 text-slate-400">
                  {g.status === 'same' && <Clamp lines={1}>{t('builds.ready.why.same')}</Clamp>}
                  <ChipList items={g.mods.map((m) => ({ key: m.mod_id, label: m.name, title: g.status === 'ships_folder' ? `${m.mod_id} · ${readyWhy(m, t)}` : m.mod_id }))} />
                </div>
              ) : (
                <ShortList className="pl-4 text-slate-300">
                  {g.mods.map((m) => (
                    <div key={m.mod_id} className="flex flex-col gap-0.5">
                      <Clamp>
                        <b className="text-slate-200" title={m.mod_id}>{m.name}</b> <span className="text-slate-400">— {readyWhy(m, t, false)}</span>
                      </Clamp>
                      {m.takes_down.length > 0 && (
                        <div className="flex items-center gap-1 pl-3 text-slate-400">
                          <span className="shrink-0">{t('builds.ready.why.takesHead')}</span>
                          <ChipList max={4} chipClass="border-amber-800/60 text-amber-200" items={m.takes_down.map((n) => ({ key: n, label: n }))} />
                        </div>
                      )}
                    </div>
                  ))}
                </ShortList>
              )}
            </div>
          ))}
          <Fold>
            <p className="pz-quiet text-[11px] text-slate-400">{t('builds.ready.summary', { from: r.from, to: r.to, ships: r.ships_folder, blocked: r.blocked, down: r.taken_down, same: r.same, unknown: r.unknown })}</p>
          </Fold>
        </>
      )}
    </section>
  );
};
