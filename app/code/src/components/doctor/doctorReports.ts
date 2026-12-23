import { BrainSessionReport, LearnedIssue } from '../../types';
import { TauriService } from '../../services/tauri';
import { changesText, crashesText, day, doubtText, fixText, onsetText, prelaunchText, sessionText, sessionWentBadly, when } from '../../utils/brain';
import { crashAdvice, fixAdvice, loadAdvice, onsetAdvice, suspectOffOffered } from '../../utils/doctorAdvice';
import { suggestGroups } from '../../utils/doctorPick';
import { BuildEvent, eventLine } from '../hub/gameNews';
import { DoctorCard, DoctorCtx, acts, change, learnedLine, openSection, showMod, titleOf, toggle } from './doctorCard';
import { huntOffer } from './doctorHunt';

export type ReportKey = 'week' | 'changed' | 'errors' | 'slowest' | 'culprit';
export const REPORTS: ReportKey[] = ['week', 'changed', 'errors', 'slowest', 'culprit'];

const errorLine = (ctx: DoctorCtx, e: { mod_id: string; code: string; params: Record<string, string>; title: string }) => `${ctx.nameOf(e.mod_id)}: ${titleOf(e)}`;
const modOf = (ctx: DoctorCtx, id?: string) => (id ? ctx.mods.find((m) => m.mod_id === id) : undefined);
const openIssues = (ctx: DoctorCtx): LearnedIssue[] => {
  const active = new Set(ctx.mods.filter((m) => m.enabled).map((m) => m.mod_id));
  return (ctx.overview?.summary.issues ?? []).filter((i) => !i.closed && active.has(i.mod_id));
};

export const lastSessionCard = (ctx: DoctorCtx, r: BrainSessionReport): DoctorCard => {
  const { t } = ctx;
  return {
    text: t('doctorChat.reportHead', { when: when(r.brief.started) }),
    lines: [
      t('doctorChat.reportLine', { minutes: r.minutes, how: sessionText(r.brief, t) }),
      r.new_errors.length ? t('doctorChat.reportNew', { count: r.new_errors.length, list: r.new_errors.slice(0, 4).map((e) => errorLine(ctx, e)).join('; ') }) : t('doctorChat.reportNoNew', { repeated: r.repeated }),
      ...r.fixes.filter((f) => f.verdict === 'worked' || f.verdict === 'not_worked').map((f) => fixText(f, ctx.nameOf, t)),
    ],
    actions: acts(showMod(ctx, modOf(ctx, r.new_errors[0]?.mod_id))),
    source: 'brain_overview (last session)',
  };
};

const week = async (ctx: DoctorCtx): Promise<DoctorCard> => {
  const { t, overview: o } = ctx;
  const from = Math.floor(Date.now() / 1000) - 7 * 86400;
  const [p, marks] = await Promise.all([TauriService.brainPeriod(ctx.paths, from), TauriService.brainMarks(ctx.paths).catch(() => [])]);
  if (!p || p.sessions + p.servers === 0) return { text: t('doctorChat.weekNone', { since: day(from) }) };
  const marked = marks.filter((m) => m.at >= from);
  const lines = [
    ...p.new_errors.slice(0, 8).map((e) => errorLine(ctx, e)),
    ...p.fixes.map((f) => fixText(f, ctx.nameOf, t)),
    p.changes && p.changes.last_good ? t('doctorChat.weekChanges', { changes: changesText(p.changes.changes, p.changes.more, ctx.nameOf, t) }) : '',
    marked.length ? t('doctorChat.marks', { count: marked.length, last: when(marked[0].at) }) : '',
    crashesText((o?.crashes ?? []).filter((c) => c.at >= from), t),
  ].filter(Boolean);
  const crashes = (o?.crashes ?? []).filter((c) => c.at >= from);
  const last = o?.recent.find((s) => !s.live && s.kind === 'client');
  return {
    text: t('doctorChat.week', { since: day(from), sessions: p.sessions, hours: (p.minutes / 60).toFixed(1), servers: p.servers, bad: p.went_badly, crashes: p.crashes, errors: p.new_errors.length }),
    advice: crashAdvice(crashes, t) ?? fixAdvice(p.fixes, t) ?? (last && sessionWentBadly(last) ? t('doctorChat.noticedLast', { last: sessionText(last, t) }) : undefined),
    lines,
    actions: acts(openSection(ctx, 'game', t('doctorChat.nav.openGame'))),
    source: 'brain_period, brain_marks',
  };
};

export const changedSince = async (ctx: DoctorCtx, since: number): Promise<DoctorCard> => {
  const { t } = ctx;
  const onset = await TauriService.brainChangesSince(ctx.paths, since);
  if (!onset || !onset.last_good) return { text: t('doctorChat.sinceNone', { since: day(since) }) };
  return {
    text: t('doctorChat.sinceChanges', { since: day(since), good: when(onset.last_good), bad: when(onset.first_bad), changes: changesText(onset.changes, onset.more, ctx.nameOf, t) }),
    advice: loadAdvice(onset, ctx.nameOf, t) ?? undefined,
    source: 'brain_overview (changes since)',
  };
};

const changed = (ctx: DoctorCtx): DoctorCard => {
  const { t, overview: o, nameOf } = ctx;
  const msgs: { line: string; advice: string | null; mod?: string }[] = [];
  for (const i of o?.insights ?? []) {
    if (i.code === 'error_onset' && i.onset) {
      let cardParams: Record<string, string> = {};
      try {
        cardParams = JSON.parse(i.params.cardParams || '{}');
      } catch {
        cardParams = {};
      }
      const title = titleOf({ code: i.params.cardCode, params: cardParams, title: i.params.title });
      msgs.push({ line: `${nameOf(i.mod_id)} — ${title} (${i.params.seen}/${i.params.on}). ${onsetText(i.onset, nameOf, t)}`, advice: onsetAdvice(i.onset, i.mod_id, nameOf, t, i.params.cardCode), mod: i.mod_id });
    } else if (i.code === 'load_slower') {
      msgs.push({ line: `${t('brain.insight.load_slower', { ...i.params, since: day(Number(i.params.since)) })} ${i.onset ? onsetText(i.onset, nameOf, t) : ''}`, advice: loadAdvice(i.onset, nameOf, t) });
    } else if (i.code === 'game_update') {
      msgs.push({ line: t('brain.insight.game_update', { ...i.params, since: day(Number(i.params.since)), mods: i.mods.map(nameOf).join(', ') }), advice: null });
    } else if (i.code === 'game_build') {
      const p = i.params;
      msgs.push({ line: eventLine({ kind: p.kind as BuildEvent['kind'], version: p.version || null, branch: p.branch, installed_version: p.installed || null, installed_branch: p.installed_branch || null, will_update: p.will_update === 'true' }, t), advice: null });
    }
  }
  if (o?.prelaunch) msgs.unshift({ line: prelaunchText(o.prelaunch, nameOf, t), advice: null });
  if (msgs.length === 0) return { text: t('doctorChat.changedNone') };
  return {
    text: msgs[0].line,
    advice: msgs.find((x) => x.advice)?.advice ?? undefined,
    lines: msgs.slice(1).map((x) => x.line),
    actions: acts(showMod(ctx, modOf(ctx, msgs[0].mod))),
    source: 'brain_overview',
  };
};

const errors = (ctx: DoctorCtx): DoctorCard => {
  const { t, nameOf } = ctx;
  const list = openIssues(ctx);
  if (list.length === 0) return { text: t('doctorChat.errorsNone'), source: 'learned_on_this_pc' };
  const byMod = new Map<string, string[]>();
  for (const i of list) byMod.set(i.mod_id, [...(byMod.get(i.mod_id) ?? []), learnedLine(ctx, i, i.first_seen)]);
  const free = [...byMod.entries()].filter(([id]) => !ctx.meta?.studio_notes?.[id]);
  return {
    text: t('doctorChat.errorsCount', { count: list.length, mod: nameOf(list[0].mod_id), title: titleOf(list[0]), seen: list[0].seen, on: list[0].on }),
    advice: onsetAdvice(null, list[0].mod_id, nameOf, t, list[0].code) ?? undefined,
    lines: list.map((i) => `${nameOf(i.mod_id)}: ${titleOf(i)} (${i.seen}/${i.on}, ${day(i.first_seen)}–${day(i.last_seen)})`),
    actions: acts(
      showMod(ctx, modOf(ctx, list[0].mod_id)),
      openSection(ctx, 'mods', t('doctorChat.nav.openMods')),
      free.length
        ? change(ctx, t('doctorAsk.noteLearned', { count: free.length }), free.map(([id, notes]) => ({ tool: 'studio_note', args: { mod_id: id, text: notes.join('\n') } })), free.map(([id]) => ({ tool: 'studio_note', args: { mod_id: id, text: '' } })))
        : null,
    ),
    source: 'learned_on_this_pc',
  };
};

const slowest = async (ctx: DoctorCtx): Promise<DoctorCard> => {
  const { t, nameOf } = ctx;
  const lt = await TauriService.modLoadTimes(ctx.paths).catch(() => null);
  const top = (lt?.mods ?? []).filter((x) => x.millis > 0).sort((a, b) => b.millis - a.millis).slice(0, 6);
  const ins = ctx.overview?.insights.find((i) => i.code === 'load_slower');
  if (top.length === 0) return { text: t('doctorChat.slowestNone') };
  return {
    text: t('doctorChat.slowest', { mod: nameOf(top[0].mod_id), secs: (top[0].millis / 1000).toFixed(1) }),
    advice: ins ? t('brain.insight.load_slower', { ...ins.params, since: day(Number(ins.params.since)) }) : undefined,
    lines: top.map((x) => `${nameOf(x.mod_id)}: ${(x.millis / 1000).toFixed(1)} s`),
    actions: acts(showMod(ctx, modOf(ctx, top[0].mod_id))),
    source: 'mod_load_times',
  };
};

const culprit = async (ctx: DoctorCtx): Promise<DoctorCard> => {
  const { t, nameOf } = ctx;
  const [list, doubts] = await Promise.all([TauriService.brainSuspects(ctx.paths, 'any'), TauriService.brainDoubts(ctx.paths)]);
  const open = doubts.length ? [t('doctorChat.doubtsHead'), ...doubts.map((d) => doubtText(d, nameOf, t))] : [];
  if (list.length === 0) return { text: t('doctorChat.culpritNone'), lines: open, actions: [huntOffer(ctx)], source: 'brain_suspects' };
  const top = list[0];
  const tied = (top.together?.length ?? 0) + (top.twins?.length ?? 0) > 0;
  const m = tied ? undefined : modOf(ctx, top.mod_id);
  const line = (x: typeof top) => {
    const counts = { withBad: x.with_bad, with: x.with, withoutBad: x.without_bad, without: x.without, sure: t(`brain.confidence.${x.confidence}`) };
    return x.together?.length ? t('doctorChat.culpritLineTied', { ...counts, mods: [x.mod_id, ...x.together].map(nameOf).join(', ') }) : t('doctorChat.culpritLine', { ...counts, mod: nameOf(x.mod_id) });
  };
  const offer = m && suspectOffOffered(top, m, ctx.modsNow()) ? m : undefined;
  const advice = tied ? 'doctorChat.advice.culpritTied' : top.confidence === 'sure' ? 'doctorChat.advice.culpritStrong' : 'doctorChat.advice.culpritCheck';
  return {
    text: t('doctorChat.culprit', { line: line(top) }),
    advice: t(advice, { mod: nameOf(top.mod_id) }),
    lines: [...list.slice(1).map(line), ...open, ...(offer ? [t('doctorChat.offSaveCaveat', { mod: offer.name })] : [])],
    actions: acts(showMod(ctx, m), offer ? toggle(ctx, offer, false) : null, huntOffer(ctx)),
    source: 'brain_suspects',
    judge: { kind: 'suspect', code: 'brain_suspect', mod_id: top.mod_id, extra: { confidence: top.confidence, together: (top.together ?? []).join(',') } },
  };
};

export const groupsCard = (ctx: DoctorCtx): DoctorCard => {
  const { t } = ctx;
  const grouped = new Set((ctx.meta?.groups ?? []).flatMap((g) => g.mods));
  const sugg = suggestGroups(ctx.mods.filter((m) => m.enabled), grouped, ctx.mods);
  if (sugg.length === 0) return { text: t('doctorChat.suggestNone') };
  return {
    text: t('doctorChat.suggestHead', { count: sugg.length }),
    lines: sugg.map((s) => t('doctorChat.suggest', { count: s.mods.length, group: s.group, mods: s.mods.slice(0, 10).map((m) => m.name).join(', ') + (s.mods.length > 10 ? '…' : '') })),
    actions: sugg.map((s) => {
      const ids = s.mods.map((m) => m.mod_id);
      return change(ctx, `${t('doctorChat.confirm')}: ${s.group}`, [{ tool: 'mod_group', args: { action: 'add', group: s.group, mod_ids: ids } }], [{ tool: 'mod_group', args: { action: 'remove', group: s.group, mod_ids: ids } }]);
    }),
    source: 'mod_notes_and_groups',
  };
};

export const reportCard = async (ctx: DoctorCtx, key: ReportKey): Promise<DoctorCard> => {
  if (key === 'week') return week(ctx);
  if (key === 'changed') return changed(ctx);
  if (key === 'errors') return errors(ctx);
  if (key === 'slowest') return slowest(ctx);
  return culprit(ctx);
};
