import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { KeptVersion, ModApiReport, MpModReport, ModInfo, profileMembers } from '../../types';
import { TauriService } from '../../services/tauri';
import { loadCommunityIndex, registriesForItem } from '../../services/communityIndex';
import { issueText } from '../../i18n/backendText';
import { STATE_ORDER, issueStateOf } from '../../utils/issueState';
import { BuildsApi } from '../builds/buildsApi';
import { Readiness, openGameBuilds } from '../builds/gameBuilds';
import { readyWhy } from '../builds/ReadinessPanel';
import { CommunityIndexSection } from '../browse/CommunityIndexSection';
import { ModBrainSection } from '../load_order/ModBrainSection';
import { openWorkshopWindow } from '../windows/open';
import { useViewerHost } from '../windows/viewerHost';
import { DiagSection, Line } from './DiagnosisParts';
import { Clamp, ShortList } from '../common/Condensed';
import { countsLine } from '../common/condense';
import type { CommunityIndex } from '../../types';

const realWorkshop = (id: string | null | undefined) => (id && id !== '0' && id !== '9999999999' ? id : null);

/** What the Studio knows and learned about one installed mod, each part linking to its full place. */
export const InstalledDiagnosis: React.FC<{ mod: ModInfo; leave: () => void }> = ({ mod, leave }) => {
  const { t } = useTranslation();
  const h = useViewerHost();
  const id = mod.mod_id;
  const entry = h.catalogById?.get(id) ?? h.catalog.find((c) => c.id === id);
  const profile = h.profiles.find((p) => p.is_active) ?? null;
  const workshopId = realWorkshop(mod.workshop_id ?? (entry?.source.kind === 'workshop' ? entry.source.workshop_id : null));
  const nameOf = (x: string) => h.mods.find((m) => m.mod_id === x)?.name ?? x;

  const [index, setIndex] = useState<CommunityIndex | null | undefined>(undefined);
  const [mp, setMp] = useState<MpModReport | null | undefined>(undefined);
  const [api, setApi] = useState<ModApiReport | null | undefined>(undefined);
  const [ready, setReady] = useState<Readiness | null | undefined>(undefined);
  const [kept, setKept] = useState<KeptVersion[] | undefined>(undefined);
  const root = entry?.root_dir ?? '';
  useEffect(() => {
    let live = true;
    const put = <T,>(set: (v: T) => void) => (v: T) => live && set(v);
    void loadCommunityIndex(h.paths).then(put(setIndex));
    void TauriService.mpCheckMods(h.paths, [id]).then((r) => (live ? setMp(r[0] ?? null) : undefined));
    if (root) void TauriService.apiLintMod(h.paths, id, root).then(put(setApi)).catch(() => live && setApi(null));
    else setApi(null);
    void BuildsApi.readiness(h.paths, null).then(put(setReady)).catch(() => live && setReady(null));
    void TauriService.listKeptVersions(h.paths).then((all) => live && setKept(all.filter((k) => k.mod_id === id)));
    return () => {
      live = false;
    };
  }, [h.paths, id, root]);

  const issues = useMemo(() => (h.healthIssues ?? []).filter((i) => i.mod_id === id || i.related.includes(id)), [h.healthIssues, id]);
  const toList = { label: t('modDiagnosis.go.modList'), onGo: () => { leave(); h.onShowInModList(id); } };
  const wait = <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-500" aria-label={t('modDiagnosis.reading')} />;

  // State in the active profile.
  const enabled = h.mods.filter((m) => m.enabled);
  const place = enabled.findIndex((m) => m.mod_id === id);
  const inProfile = profile ? profileMembers(profile).includes(id) : false;
  const load = entry?.loadability.status;

  const registries = registriesForItem(index ?? null, workshopId ?? '', [id]);
  const readyMod = ready && ready.from !== ready.to ? ready.mods.find((m) => m.mod_id === id) : undefined;
  const latestKept = kept?.slice().sort((a, b) => b.kept_at.localeCompare(a.kept_at))[0];
  const byState: Partial<Record<string, number>> = {};
  for (const i of issues) byState[issueStateOf(i)] = (byState[issueStateOf(i)] ?? 0) + 1;
  const indexIssues = registries.reduce((n, r) => n + r.issues.length, 0);

  return (
    <div className="flex flex-col">
      <DiagSection title={t('modDiagnosis.sec.state')} goTo={toList}>
        {!profile ? (
          <Line tone="info">{t('modDiagnosis.state.noProfile')}</Line>
        ) : mod.enabled && place >= 0 ? (
          <Line tone="good">{t('modDiagnosis.state.on', { profile: profile.name, place: place + 1, count: enabled.length })}</Line>
        ) : inProfile ? (
          <Line tone="info">{t('modDiagnosis.state.off', { profile: profile.name })}</Line>
        ) : (
          <Line tone="info">{t('modDiagnosis.state.notIn', { profile: profile.name })}</Line>
        )}
        {mod.not_installed && <Line tone="bad">{t('modDiagnosis.state.notInstalled')}</Line>}
        {load && load !== 'loadable' && <Line tone="bad">{t(`modDiagnosis.state.load.${load}`)}</Line>}
      </DiagSection>

      <DiagSection
        title={t('modDiagnosis.sec.findings', { count: issues.length })}
        goTo={issues.length > 0 && h.onGoToHealth ? { label: t('modDiagnosis.go.diagnostics'), onGo: () => { leave(); h.onGoToHealth?.(issues[0]); } } : null}
        headline={
          h.healthIssues === null ? (
            <Line tone="info">{t('modDiagnosis.findings.notYet')}</Line>
          ) : issues.length === 0 ? (
            <Line tone="good">{t('modDiagnosis.findings.none')}</Line>
          ) : (
            <Line tone={byState.act ? 'bad' : byState.recommended ? 'warn' : 'info'}>
              {countsLine(STATE_ORDER.map((st) => ({ label: t(`health.state.${st}.word`), count: byState[st] ?? 0 })))}
            </Line>
          )
        }
        detailsOpen={!!byState.act}
        details={
          issues.length > 0 && (
            <ShortList>
              {issues.map((i, k) => {
                const st = issueStateOf(i);
                return (
                  <Line key={k} tone={st === 'act' ? 'bad' : st === 'recommended' ? 'warn' : 'info'}>
                    <Clamp>{issueText(i)}</Clamp>
                  </Line>
                );
              })}
            </ShortList>
          )
        }
      />

      <DiagSection title={t('modDiagnosis.sec.learned')} goTo={toList}>
        <ModBrainSection paths={h.paths} modId={id} name={nameOf} />
      </DiagSection>

      <DiagSection
        title={t('modDiagnosis.sec.index')}
        goTo={workshopId ? { label: t('modDiagnosis.go.page'), onGo: () => openWorkshopWindow('workshop', workshopId, mod.name) } : null}
        headline={
          index === undefined ? wait : registries.length === 0 ? (
            <Line tone="info"><Clamp lines={1}>{t('modDiagnosis.index.none')}</Clamp></Line>
          ) : indexIssues > 0 ? (
            <Line tone="warn">{t('modDiagnosis.head.index', { count: indexIssues })}</Line>
          ) : (
            <Line tone="good">{t('modDiagnosis.before.p.indexClean')}</Line>
          )
        }
        details={registries.length > 0 && <div className="[&>section>h3]:hidden"><CommunityIndexSection registries={registries} installedBuild={h.installedBuild} nameOf={(x) => index?.mods[x]?.name ?? nameOf(x)} /></div>}
      />

      <DiagSection
        title={t('modDiagnosis.sec.mp')}
        headline={
          mp === undefined ? wait : !mp ? (
            <Line tone="info">{t('modDiagnosis.mp.none')}</Line>
          ) : (
            <Line tone={mp.report.verdict === 'no' || mp.report.verdict === 'partial' ? 'warn' : 'good'}>
              <b>{t(`mpCheck.verdict.${mp.report.verdict}`)}</b>
            </Line>
          )
        }
        details={
          mp && (
            <>
              <div>{t(`mpCheck.verdictWhy.${mp.report.verdict}`)}</div>
              {mp.report.declared_quote && <div className="text-slate-400">{t('modDiagnosis.mp.quote', { quote: mp.report.declared_quote })}</div>}
              <div className="text-slate-500">{t('mpCheck.list.scope')}</div>
            </>
          )
        }
      />

      <DiagSection
        title={t('modDiagnosis.sec.api')}
        headline={
          api === undefined ? wait : !api ? (
            <Line tone="info">{t('modDiagnosis.api.none')}</Line>
          ) : api.findings.length === 0 ? (
            <Line tone="good"><Clamp lines={1}>{t('modDiagnosis.api.clean', { calls: api.calls_checked, files: api.files_checked })}</Clamp></Line>
          ) : (
            <Line tone="warn">{t('modDiagnosis.head.apiMissing', { count: api.findings.length })}</Line>
          )
        }
        details={
          api && (api.findings.length > 0 || api.has_java) && (
            <>
              {api.findings.length > 0 && <div className="text-slate-500">{t('modDiagnosis.head.apiNote')}</div>}
              {api.findings.length > 0 && (
                <ShortList>
                  {api.findings.map((f, k) => (
                    <div key={k} className="font-mono text-[10.5px] text-slate-400 truncate" title={`${f.file}:${f.line}`}>
                      {f.name} · {f.file}:{f.line}{f.suggestion ? ` → ${f.suggestion}?` : ''}
                    </div>
                  ))}
                </ShortList>
              )}
              {api.has_java && <div className="text-slate-500">{t('modDiagnosis.api.java')}</div>}
            </>
          )
        }
      />

      <DiagSection
        title={t('modDiagnosis.sec.ready')}
        goTo={ready && ready.from !== ready.to ? { label: t('modDiagnosis.go.builds'), onGo: () => openGameBuilds('ready') } : null}
        headline={
          ready === undefined ? wait : !ready || ready.from === ready.to ? (
            <Line tone="info">{t('modDiagnosis.ready.none')}</Line>
          ) : !readyMod ? (
            <Line tone="info"><Clamp lines={1}>{t('modDiagnosis.ready.notInList', { to: ready.to })}</Clamp></Line>
          ) : (
            <Line tone={readyMod.status === 'blocked' ? 'bad' : readyMod.status === 'taken_down' ? 'warn' : readyMod.status === 'unknown' ? 'info' : 'good'}>
              {t('modDiagnosis.head.ready', { to: ready.to, state: t(`modDiagnosis.head.readyState.${readyMod.status}`) })}
            </Line>
          )
        }
        details={readyMod && <div>{readyWhy(readyMod, t)}</div>}
      />

      <DiagSection title={t('modDiagnosis.sec.kept')} goTo={kept && kept.length > 0 ? toList : null}>
        {kept === undefined ? wait : kept.length === 0 ? (
          <Line tone="info">{t('modDiagnosis.kept.none')}</Line>
        ) : (
          <>
            <Line tone="good">{t('modDiagnosis.kept.some', { count: kept.length, when: latestKept?.kept_at.slice(0, 10) ?? '' })}</Line>
            {kept.some((k) => k.in_use) && <Line tone="info">{t('modDiagnosis.kept.inUse')}</Line>}
          </>
        )}
      </DiagSection>
    </div>
  );
};
