import { DiaryPeek } from './DoctorDiary';
import { LearnedLine } from '../health/DiagnosticsPanels';
import { diagGroups } from '../../utils/diagGroups';
import { useDeveloper } from '../../hooks/useDeveloper';
import { Brain } from 'lucide-react';
import { guidedIssues, ReadAloud } from './Dialogue';
import './doctorDesk.css';
import { DoctorBadge } from './DoctorBadge';
import { LocalPanel } from './LocalPanel';
import { openCompanion } from '../windows/open';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, Search, ChevronRight, Loader2, Blocks, Activity, Hammer, Sparkles, BookOpen, PanelsTopLeft } from 'lucide-react';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { ModFindings, SuggestedGroups } from './DoctorReview';
import { HealthReport, ModInfo } from '../../types';
import { Button } from '../../theme/ui';
import { knowledgeGraph } from './knowledgeGraph';
import { cardText } from '../../i18n/backendText';
import { fixText } from '../../utils/brain';
import { offeredFixes, fixLabel } from '../health/healthFixes';
import { DoctorPlan, type Planning } from './ReviewPlanPanel';
import type { TranslatedErrorCard } from '../../types';
import { issueText } from '../../i18n/backendText';
import { openWikiPage, openWikiSearch } from '../../wiki/wikiEvents';
import { ChatGptPanel } from './ChatGptPanel';
import { AnswerCard } from './AnswerCard';
import { ModPicker } from './ModPicker';
import { DoctorCard } from './doctorCard';
import { REPORTS, ReportKey, groupsCard, lastSessionCard, reportCard } from './doctorReports';
import { modCard } from './doctorModCard';
import { DoctorHandlers, useDoctorCtx } from './useDoctorCtx';

const noCards: TranslatedErrorCard[] = [];

export const AskDoctor: React.FC<{ symptoms?: React.ReactNode; workshop?: React.ReactNode; floating?: boolean; paths: StudioPathsUI; mods: ModInfo[]; healthReport?: HealthReport | null; cards?: TranslatedErrorCard[] } & Planning & DoctorHandlers> = ({ symptoms, workshop, floating, paths, mods, healthReport, cards = noCards, inspect, monitor, checking, recheck, execution, ...handlers }) => {
  const { t, i18n } = useTranslation();
  const { ctx, card, setCard, loaded } = useDoctorCtx(paths, mods, handlers);
  const [busy, setBusy] = useState<string | null>(null);
  const request = useRef(0);
  const [help, setHelp] = useState('');
  const [query, setQuery] = useState('');
  const dev = useDeveloper();
  const learnedReport = React.useMemo(() => healthReport ? { ...healthReport, issues: diagGroups(healthReport.issues).shown } : null, [healthReport]);
  type Page = 'memory' | 'symptoms' | 'home' | 'mod' | 'game' | 'build' | 'results' | 'ai' | 'act' | 'recommended';
  const [page, move] = useState<Page>('home');
  const pending = guidedIssues(healthReport,checking);

  const [resume, setResume] = useState<Page>();
  const root = useRef<HTMLDivElement>(null);
  const enter = (next: Page) => {
    if (next !== page || next === 'results') {
      ++request.current;
      setBusy(null);
      setCard(null);
    }

    if(next==='home' && page!=='home') setResume(page);
    move(next);
    const pane = root.current?.closest('[data-win-body]');
    if (pane) pane.scrollTop = 0;
  };
  const active = !!query;
  const graph = React.useMemo(() => active ? knowledgeGraph(i18n.language, mods, healthReport, cards, ctx.overview) : null, [active, i18n.language, mods, healthReport, cards, ctx.overview]);
  const guide = React.useMemo(() => graph?.(query), [graph, query]);
  const lookUp = (id: string) => { enter('results'); setHelp(id); setQuery(id); };
  const load = async (key: string, make: () => Promise<DoctorCard> | DoctorCard) => {
    const id = ++request.current;
    setBusy(key);
    setCard(null);
    try {
      const next = await make();
      if (request.current === id) setCard(next);
    } catch (err) {
      if (request.current === id) setCard({ text: t('doctorChat.failed', { reason: String(err) }) });
    } finally {
      if (request.current === id) setBusy(null);
    }
  };

  const report = (key: ReportKey) => (
    <Button key={key} size="sm" tone="neutral" aria-pressed={busy === key} disabled={!loaded || !!busy} onClick={() => void load(key, () => reportCard(ctx, key))}>
      {busy === key && <Loader2 className="w-3 h-3 animate-spin inline mr-1" aria-hidden="true" />}
      {t(`doctorAsk.report.${key}`)}
    </Button>
  );

  const choice = (id: 'symptoms' | 'mod' | 'game' | 'build', Icon: typeof Blocks, hue: string) => (
    <button data-tone="go" type="button" className="doc-choice" onClick={() => enter(id)}>
      <span className="doc-tile" style={{ '--hue': hue } as React.CSSProperties}><Icon size={22}/></span>
      <span><strong>{t('doctorDesk.' + id)}</strong><small>{t('doctorDesk.' + id + 'Hint')}</small></span>
      <ChevronRight size={16}/>
    </button>
  );
  const search = <form className="doc-search" onSubmit={e => {
    e.preventDefault();
    if (!help.trim()) { openWikiSearch(); return; }
    setQuery(help.trim());
    enter('results');
  }}>
    <Search size={17} aria-hidden="true"/>
    <input value={help} maxLength={200} onChange={e => { setHelp(e.target.value); setQuery(''); setCard(null); }}
      placeholder={t('doctorAsk.helpPlaceholder')} aria-label={t('doctorAsk.helpLabel')}/>
    <button type="submit" data-tone="go" title={t('doctorAsk.consult')} aria-label={t('doctorAsk.consult')}><ArrowRight size={18}/></button>
  </form>;
  return (
    <div data-object="ask-doctor" ref={root} className="doc-desk" data-thinking={!!busy || checking}>
      {page === 'home' ? <>
        <div className="doc-head" data-alert={!!pending?.act.length}><DoctorBadge/><h2>{t('doctorDesk.welcome')}</h2></div>
        <div className="doc-guide my-3">
          {checking && <span role="status" className="text-xs">{t('health.checking.button')}</span>}
          {pending && inspect && (['act','recommended'] as const).map(key=>pending[key].length>0 && <Button key={key} tone={key==='act'?'danger':'neutral'} type="button" onClick={()=>enter(key)}>
            {t('doctorFlow.'+key)} · {pending[key].length} <ChevronRight size={15}/>
          </Button>)}
          {pending && !pending.act.length && !pending.recommended.length && !healthReport?.incomplete?.length && <small>{t('doctorFlow.clear')}</small>}
        </div>
        {resume && <div className="flex items-center gap-1">
          <Button type="button" tone="neutral" size="sm" onClick={()=>enter(resume)}>{t('doctorFlow.resume')} · {t(resume==='memory'?'modDiagnosis.sec.learned':resume==='ai'?'doctorFlow.chat':resume==='act'||resume==='recommended'?'doctorFlow.'+resume:'doctorDesk.'+resume)}</Button>
          <Button type="button" tone="neutral" kind="quiet" size="sm" onClick={()=>{setResume(undefined);setHelp('');setQuery('');}}>{t('doctorFlow.restart')}</Button>
        </div>}
        <div className="doc-actions">
          {symptoms && choice('symptoms', Activity, 'var(--color-amber-300)')}
          {choice('mod', Blocks, 'var(--color-teal-300)')}
          {choice('game', Activity, 'var(--color-sky-300)')}
          {workshop && choice('build', Hammer, 'var(--color-amber-300)')}
          {!floating && inspect && <button type="button" data-tone="go" className="doc-link" onClick={openCompanion}><PanelsTopLeft size={16}/>{t('companion.window')} ↗</button>}
        </div>
        <button type="button" className="doc-link mt-3" data-tone="go" onClick={() => enter('memory')}><Brain size={16}/>{t('modDiagnosis.sec.learned')}<ChevronRight size={15}/></button>
      </> : <div className="doc-tools">
        <button type="button" data-tone="go" className="doc-link" onClick={() => enter('home')}><ArrowLeft size={16}/>{t('doctorDesk.back')}</button>
        <strong>{t(page === 'memory' ? 'modDiagnosis.sec.learned' : page === 'ai' ? 'doctorFlow.chat' : page==='act'||page==='recommended' ? 'doctorFlow.'+page : 'doctorDesk.' + page)}</strong>
      </div>}
      {page === 'memory' && <div className="diag-learned"><LearnedLine paths={paths} report={learnedReport} ruleIds={dev} diary={<DiaryPeek paths={paths} nameOf={ctx.nameOf} />} /></div>}
      {page === 'results' && search}
      <div className="doc-body">
      {(page==='act'||page==='recommended') && <div className="doc-guide">
        <div className="doc-prompt"><DoctorBadge/>{t('doctorFlow.pick')}</div>
        {!pending ? <p>{t('doctorPlan.wait')}</p> : pending[page].length===0 ? <p>{t('doctorFlow.clear')}</p> :
          pending[page].map((issue,index)=><section key={index} className="pz-card p-3 space-y-2">
            <p>{issueText(issue)}</p>
            <div className="flex flex-wrap gap-1">
              {inspect && <Button type="button" tone="neutral" size="sm" onClick={()=>inspect(issue)}>{t('doctorFlow.open')} ↗</Button>}
              {issue.mod_id && <Button type="button" tone="neutral" size="sm" onClick={()=>lookUp(issue.mod_id!)}>{ctx.nameOf(issue.mod_id)}</Button>}
              <ReadAloud text={issueText(issue)}/>
            </div>
          </section>)}
      </div>}
      {page === 'build' && workshop}
      {page === 'mod' && <>
        <div className="doc-prompt"><DoctorBadge/>{t('doctorFlow.which')}</div>
        <div className="doc-guide">{Array.from(new Set([...(pending?.act??[]),...(pending?.recommended??[])].map(i=>i.mod_id))).filter((id):id is string=>!!id).slice(0,4).map(id=>
          <Button key={id} tone="neutral" type="button" onClick={()=>lookUp(id)}>{ctx.nameOf(id)}</Button>)}</div>
        <ModPicker mods={mods} label={t('doctorAsk.modLabel')} onPick={(m) => void load('mod', () => modCard(ctx, m))} />
      </>}
      {symptoms && <div hidden={page !== 'symptoms'}>{symptoms}</div>}
      {page === 'game' && <>
      <div className="mt-3 flex flex-col gap-2">
        <div className="doc-prompt"><DoctorBadge/>{t('doctorFlow.question')}</div>
        {ctx.overview?.last_report && <Button type="button" tone="neutral" disabled={!!busy} onClick={()=>void load('last',()=>lastSessionCard(ctx,ctx.overview!.last_report!))}>{t('doctorFlow.last')}</Button>}
        <div className="grid grid-cols-2 gap-2" role="group" data-menu-subject="choice">
          {REPORTS.map(report)}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button kind="quiet" size="sm" tone="neutral" disabled={!loaded || !!busy} onClick={() => void load('groups', () => groupsCard(ctx))}>
          {t('doctorChat.chips.groups')}
        </Button>
      </div>
      </>}
      {(page === 'mod' || page === 'game' || page === 'results') && <>
      {(!loaded || busy === 'groups' || busy === 'mod') && (
        <div className="pz-quiet flex items-center gap-2 text-[11.5px] text-slate-400">
          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          {t('brain.history.loading')}
        </div>
      )}
      {card && (
        <AnswerCard paths={paths} card={card} onClose={() => setCard(null)}>
          <ReadAloud text={[card.text,card.advice,...(card.lines??[])].filter(Boolean).join('. ')}/>
          {card.modId && <Button type="button" size="sm" tone="neutral" onClick={()=>lookUp(card.modId!)}>{t('doctorFlow.related')}</Button>}
          {card.modId && healthReport && <ModFindings id={card.modId} report={healthReport} />}
          {card.suggestions && <SuggestedGroups ctx={ctx} suggestions={card.suggestions} />}
        </AnswerCard>
      )}
      </>}
      {page === 'results' && <>
      {guide && <div aria-live="polite" className="flex flex-col gap-2 text-sm">
        {guide.mod && <section>
          <strong>{guide.mod.name}</strong> · {guide.mod.mod_id}
          <Button type="button" size="sm" kind="quiet" disabled={!loaded || !!busy} onClick={() => void load('mod', () => modCard(ctx, guide.mod!))}>{t('doctorGraph.history')} ↗</Button>
          {(['requires', 'requiredBy'] as const).map(key => guide[key].length > 0 && <details key={key}>
            <summary className="cursor-pointer">{t('doctorGraph.' + key)} ({guide[key].length})</summary>
            <div className="flex flex-wrap gap-1 max-h-36 overflow-auto">{guide[key].map(id => <Button type="button" kind="quiet" size="sm" key={id} onClick={() => lookUp(id)}>{ctx.nameOf(id)}</Button>)}</div>
          </details>)}
        </section>}
        {guide.partial && <p>{t('doctorGraph.partial')}</p>}
        {guide.evidence.length > 0 && <section>
          <strong>{t('doctorAsk.findings')} ({guide.evidence.length})</strong>
          <ul className="max-h-32 overflow-auto">{guide.evidence.map((item, index) => <li key={index} className="mb-1">{issueText(item)}
            {inspect && <Button size="sm" kind="quiet" type="button" onClick={() => inspect(item)}>{t('doctorGraph.review')} ↗</Button>}
            {offeredFixes(item, mods, { kind: 'profile' }).fixes.map((fix, n) => <div key={n} className="text-xs text-ink-3">{t('doctorGraph.option')} · {fixLabel(fix)}</div>)}
          </li>)}</ul>
        </section>}
        <div className="flex flex-wrap items-center gap-2">
          {guide.shared.length > 0 && <details className="w-full">
            <summary className="cursor-pointer">{t('doctorGraph.shared')} ({guide.shared.length})</summary>
            <ul className="max-h-40 overflow-auto">{guide.shared.map((item, index) => <li key={index}>
              {issueText(item)}
              {inspect && <Button size="sm" kind="quiet" type="button" onClick={() => inspect(item)}>{t('doctorGraph.review')} ↗</Button>}
            </li>)}</ul>
          </details>}
          {guide.log.length > 0 && <details className="w-full">
            <summary className="cursor-pointer">{t('doctorGraph.log')} ({guide.log.length})</summary>
            <p className="text-xs text-ink-3">{t('doctorGraph.note')}</p>
            <ul className="max-h-40 overflow-auto">{guide.log.map((c, i) => <li key={i}>{c.mod_name && c.mod_name + ' · '}{cardText(c, 'title')}</li>)}</ul>
            {monitor && <Button size="sm" kind="quiet" type="button" onClick={monitor}>Monitor Center ↗</Button>}
          </details>}
          {(guide.handled.length + guide.history.length > 0) && <details className="w-full">
            <summary className="cursor-pointer">{t('doctorGraph.past')} ({guide.handled.length + guide.history.length})</summary>
            <ul className="max-h-36 overflow-auto">
              {guide.handled.map((i, n) => <li key={'i'+n}>{issueText(i)}</li>)}
              {guide.history.map((f, n) => <li key={'f'+n}>{fixText(f, ctx.nameOf, t)}</li>)}
            </ul>
          </details>}
          <strong>{t(guide.sources.length ? 'doctorAsk.sources' : 'doctorAsk.noSource')}</strong>
          <Button type="button" size="sm" kind="quiet" tone="neutral" onClick={() => enter('home')}>{t('doctor.close')}</Button>
        </div>
        {guide.sources.map((s, index) => <section key={s.id}>
          <Button type="button" size="sm" kind="quiet" tone="neutral" onClick={() => openWikiPage(s.id, s.section)}>{s.title} ↗</Button>
          {index === 0 && s.text && <p className="pz-body mt-1">{s.text}</p>}
        </section>)}
      </div>}
      </>}
      <div hidden={page !== 'game' && page !== 'results'}>
      {recheck && <DoctorPlan execution={execution} report={healthReport} mods={mods} memory={ctx.overview} selected={guide?.mod} inspect={inspect} monitor={monitor} checking={checking} recheck={recheck} />}
      </div>
      {inspect && <section hidden={page !== 'ai'} className="doc-providers">
        <p className="text-xs">{t('doctorAsk.blurb')}</p>
      <ChatGptPanel report={checking ? null : healthReport ?? null} mods={mods} inspect={inspect} search={help.trim() || guide?.mod?.name} />
        <LocalPanel report={checking ? null : healthReport ?? null}/>
      </section>}
      </div>
      <div className="doc-footer">
        {page!=='results' && <button type="button" data-tone="go" className="doc-link" onClick={()=>enter('results')}><Search size={15}/>{t('doctorFlow.find')}</button>}
        <button type="button" data-tone="go" className="doc-link" onClick={() => openWikiSearch(help.trim())}><BookOpen size={15}/>Wiki ↗</button>
        {inspect && page !== 'ai' && <button type="button" data-tone="go" className="doc-link ml-auto" onClick={() => enter('ai')}><Sparkles size={15}/>{t('doctorFlow.chat')} · {t('companion.ai')}</button>}
      </div>
    </div>
  );
};
