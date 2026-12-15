import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, PackageSearch } from 'lucide-react';
import { CommunityIndex, WorkshopItemDetails, profileMembers } from '../../types';
import { TauriService, explainError } from '../../services/tauri';
import { loadCommunityIndex, registriesForItem } from '../../services/communityIndex';
import { openWorkshopWindow } from '../windows/open';
import { useViewerHost } from '../windows/viewerHost';
import { DiagSection, Line } from './DiagnosisParts';
import { BeforeInput, Point, Tone, beforeInstall } from './modDiagnosis';
import { Clamp } from '../common/Condensed';
import { countsLine } from '../common/condense';

const TONES: Tone[] = ['bad', 'warn', 'good', 'info'];

const OVERALL_TONE = { no: 'border-red-700/60 bg-red-950/30 text-red-100', maybe: 'border-amber-700/60 bg-amber-950/25 text-amber-100', nothing_against: 'border-slate-700 bg-slate-900/60 text-slate-100' };

/** A Workshop item not installed: what can honestly be said about it working in the active profile. */
export const BeforeInstallDiagnosis: React.FC<{ workshopId: string; onTitle: (title: string) => void }> = ({ workshopId, onTitle }) => {
  const { t } = useTranslation();
  const h = useViewerHost();
  const [details, setDetails] = useState<WorkshopItemDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState<CommunityIndex | null>(null);
  const [mp, setMp] = useState<BeforeInput['mp']>(undefined);

  useEffect(() => {
    let live = true;
    void loadCommunityIndex(h.paths).then((i) => live && setIndex(i));
    TauriService.workshopItemDetails(workshopId)
      .then((d) => {
        if (!live) return;
        setDetails(d);
        if (d.item.title) onTitle(d.item.title);
        return TauriService.mpDeclared(`${d.item.title}\n${d.description}`).then((m) => live && setMp(m)).catch(() => undefined);
      })
      .catch((e) => live && setError(explainError(e)));
    return () => {
      live = false;
    };
  }, [h.paths, workshopId]); // eslint-disable-line react-hooks/exhaustive-deps

  const profile = h.profiles.find((p) => p.is_active) ?? null;
  const verdict = useMemo(() => {
    if (!details) return null;
    const installedByItem = new Map<string, string[]>();
    for (const c of h.catalog) if (c.source.kind === 'workshop') installedByItem.set(c.source.workshop_id, [...(installedByItem.get(c.source.workshop_id) ?? []), c.id]);
    return beforeInstall({
      builds: details.item.builds,
      timeUpdated: details.item.time_updated,
      required: details.required_items,
      installedByItem,
      profileName: profile?.name ?? null,
      profileMembers: new Set(profile ? profileMembers(profile) : []),
      installedBuild: h.installedBuild,
      gameUpdated: h.install?.last_updated ?? null,
      registries: registriesForItem(index, workshopId, []),
      mp,
      nameOf: (id) => index?.mods[id]?.name ?? h.mods.find((m) => m.mod_id === id)?.name ?? id,
    });
  }, [details, h.catalog, h.installedBuild, h.install, h.mods, index, mp, profile, workshopId]);

  if (error) return <Line tone="warn">{t('modDiagnosis.before.failed', { error })}</Line>;
  if (!details || !verdict) {
    return (
      <div className="pz-quiet flex items-center gap-2 text-[11.5px] text-slate-400 py-3">
        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> {t('modDiagnosis.before.reading')}
      </div>
    );
  }
  const point = (p: Point, k: number) => (
    <Line key={`${p.key}-${k}`} tone={p.tone} certainty={p.certainty}>
      <Clamp>
        {t(`modDiagnosis.before.p.${p.key}`, p.params)}
        {p.params?.build && p.key.startsWith('indexIssue') ? <span className="text-slate-500"> ({t('modDiagnosis.before.seenOn', { build: p.params.build })})</span> : null}
      </Clamp>
    </Line>
  );
  const first = verdict.points.filter((p) => p.tone === 'bad' || p.tone === 'warn');
  const rest = verdict.points.filter((p) => p.tone !== 'bad' && p.tone !== 'warn');
  return (
    <div className="flex flex-col">
      <DiagSection title={t('modDiagnosis.before.title')} goTo={{ label: t('modDiagnosis.go.page'), onGo: () => openWorkshopWindow('workshop', workshopId, details.item.title) }}>
        <div className={`pz-card border px-3 py-2 ${OVERALL_TONE[verdict.overall]}`}>
          <div className="text-xs font-bold">{profile ? t('modDiagnosis.before.question', { profile: profile.name }) : t('modDiagnosis.before.questionNoProfile')}</div>
          <div className="text-[11.5px] mt-0.5">{t(`modDiagnosis.before.overall.${verdict.overall}`)}</div>
        </div>
      </DiagSection>
      {/* The points against or to look at show; the ones for it and the notes wait under Details. */}
      <DiagSection
        title={t('modDiagnosis.before.points')}
        headline={<div className="text-slate-400">{countsLine(TONES.map((tone) => ({ label: t(`modDiagnosis.head.tone.${tone}`), count: verdict.points.filter((p) => p.tone === tone).length })))}</div>}
        details={rest.length > 0 && rest.map(point)}
      >
        {first.map(point)}
      </DiagSection>
      <DiagSection title={t('modDiagnosis.before.afterTitle')}>
        <div className="flex items-start gap-1.5 text-slate-400">
          <PackageSearch className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
          <Clamp className="flex-1 min-w-0">{t('modDiagnosis.before.after')}</Clamp>
        </div>
      </DiagSection>
    </div>
  );
};
