import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HelpCircle, Loader2, Stethoscope, Undo2 } from 'lucide-react';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { ModInfo } from '../../types';
import { Button, Heading, Panel } from '../../theme/ui';
import { openWikiSearch } from '../../wiki/wikiEvents';
import { AnswerCard } from './AnswerCard';
import { ModPicker } from './ModPicker';
import { DoctorCard, doctorUndo, undoLast } from './doctorCard';
import { REPORTS, ReportKey, groupsCard, lastSessionCard, reportCard } from './doctorReports';
import { modCard } from './doctorModCard';
import { DoctorHandlers, useDoctorCtx } from './useDoctorCtx';

const SEEN_KEY = 'pz_doctor_memory';
const seenReport = (): number | undefined => {
  try {
    return (JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') as { reported?: number }).reported;
  } catch {
    return undefined;
  }
};
const markReport = (at: number) => {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(SEEN_KEY) || '{}'), reported: at }));
  } catch {
    localStorage.setItem(SEEN_KEY, JSON.stringify({ reported: at }));
  }
};

export const AskDoctor: React.FC<{ paths: StudioPathsUI; mods: ModInfo[] } & DoctorHandlers> = ({ paths, mods, ...handlers }) => {
  const { t } = useTranslation();
  const { ctx, card, setCard, loaded } = useDoctorCtx(paths, mods, handlers);
  const [busy, setBusy] = useState<string | null>(null);
  const [help, setHelp] = useState('');
  const [canUndo, setCanUndo] = useState(!!doctorUndo.last());
  useEffect(() => doctorUndo.subscribe(() => setCanUndo(!!doctorUndo.last())), []);

  useEffect(() => {
    const r = ctx.overview?.last_report;
    if (!loaded || !r || r.brief.started === seenReport()) return;
    markReport(r.brief.started);
    setCard(lastSessionCard(ctx, r));
  }, [loaded, ctx, setCard]);

  const load = async (key: string, make: () => Promise<DoctorCard> | DoctorCard) => {
    setBusy(key);
    try {
      setCard(await make());
    } catch (err) {
      setCard({ text: t('doctorChat.failed', { reason: String(err) }) });
    } finally {
      setBusy(null);
    }
  };

  const report = (key: ReportKey) => (
    <Button key={key} size="sm" tone="neutral" aria-pressed={busy === key} disabled={!loaded || !!busy} onClick={() => void load(key, () => reportCard(ctx, key))}>
      {busy === key && <Loader2 className="w-3 h-3 animate-spin inline mr-1" aria-hidden="true" />}
      {t(`doctorAsk.report.${key}`)}
    </Button>
  );

  return (
    <Panel data-object="ask-doctor" className="p-4 flex flex-col gap-3">
      <div className="flex items-start gap-2">
        <Stethoscope className="w-5 h-5 text-teal-300 shrink-0" aria-hidden="true" />
        <div>
          <Heading as="h2" className="text-sm">{t('doctorChat.title')}</Heading>
          <div className="pz-quiet text-[11px] text-slate-400 leading-relaxed">{t('doctorAsk.blurb')}</div>
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <span className="pz-label text-[11px] text-slate-400">{t('doctorAsk.reports')}</span>
        <div className="flex flex-wrap gap-1.5" role="group" data-menu-subject="choice">
          {REPORTS.map(report)}
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <ModPicker mods={mods} label={t('doctorAsk.modLabel')} onPick={(m) => void load('mod', () => modCard(ctx, m))} />
        <form
          className="flex-1 min-w-[200px]"
          onSubmit={(e) => {
            e.preventDefault();
            openWikiSearch(help.trim());
            setHelp('');
          }}
        >
          <label className="pz-label block text-[11px] text-slate-400 mb-1">{t('doctorAsk.helpLabel')}</label>
          <div className="flex items-center gap-1.5">
            <HelpCircle className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
            <input
              value={help}
              onChange={(e) => setHelp(e.target.value)}
              placeholder={t('doctorAsk.helpPlaceholder')}
              aria-label={t('doctorAsk.helpLabel')}
              className="pz-input pz-input-s flex-1 min-w-0 border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[12px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-600"
            />
            <Button type="submit" size="sm" tone="neutral">{t('doctorAsk.helpGo')}</Button>
          </div>
        </form>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button kind="quiet" size="sm" tone="neutral" disabled={!loaded} onClick={() => setCard(groupsCard(ctx))}>
          {t('doctorChat.chips.groups')}
        </Button>
        {canUndo && (
          <Button kind="quiet" size="sm" tone="neutral" onClick={() => {
              const what = doctorUndo.last()?.label ?? '';
              void load('undo', async () => {
                await undoLast(ctx);
                return { text: t('doctorAsk.undone', { what }) };
              });
            }}>
            <Undo2 className="w-3 h-3 inline mr-1" aria-hidden="true" />
            {t('doctorAsk.undo', { what: doctorUndo.last()?.label ?? '' })}
          </Button>
        )}
      </div>
      {!loaded && (
        <div className="pz-quiet flex items-center gap-2 text-[11.5px] text-slate-400">
          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          {t('brain.history.loading')}
        </div>
      )}
      {card && <AnswerCard paths={paths} card={card} onClose={() => setCard(null)} />}
    </Panel>
  );
};
