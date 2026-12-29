import i18next from 'i18next';
import { doctorReviewWords } from './doctorReviewWords';
import { ModInfo } from '../../types';
import { TauriService } from '../../services/tauri';
import { day, fixText, onsetText } from '../../utils/brain';
import { fixAdvice, onsetAdvice } from '../../utils/doctorAdvice';
import { whyInList } from '../../utils/doctorPick';
import { DoctorCard, DoctorCtx, acts, notesAction, learnedLine, showMod, titleOf, toggle } from './doctorCard';

const whyLine = (ctx: DoctorCtx, m: ModInfo): string => {
  const { t } = ctx;
  const why = whyInList(m, ctx.mods, ctx.meta?.groups ?? []);
  const parts = [
    why.neededBy.length ? t('doctorAsk.mod.neededBy', { mods: why.neededBy.slice(0, 5).map((x) => x.name).join(', '), count: why.neededBy.length }) : t('doctorAsk.mod.neededByNone'),
    why.groups.length ? t('doctorAsk.mod.inGroups', { groups: why.groups.join(', ') }) : '',
  ];
  return parts.filter(Boolean).join(' ');
};

export const modCard = async (ctx: DoctorCtx, m: ModInfo): Promise<DoctorCard> => {
  const { t, nameOf } = ctx;
  const h = await TauriService.brainModHistory(ctx.paths, m.mod_id).catch(() => null);
  const now = ctx.modsNow().find((x) => x.mod_id === m.mod_id) ?? m;
  const lines = [t(now.enabled ? 'doctorAsk.mod.on' : 'doctorAsk.mod.off'), whyLine(ctx, m)];
  const own = ctx.meta?.notes[m.mod_id];
  const studio = ctx.meta?.studio_notes?.[m.mod_id];
  if (own) lines.push(`${t('modList.row.noteHead')}: ${own}`);
  if (studio) lines.push(`${t('brain.studioNote.label')}: ${studio}`);
  const open = (h?.errors ?? []).filter((e) => !e.stopped);
  const base = acts(showMod(ctx, m), toggle(ctx, m, !now.enabled));
  if (!h) return { modId: m.mod_id, text: m.name + ' · ' + doctorReviewWords(i18next.language).unavailable, lines, actions: base, source: 'mod_notes_and_groups' };
  if (h.sessions === 0) return { modId: m.mod_id, text: `${m.name}: ${t('brain.history.none')}`, lines, actions: base, source: 'brain_mod_history, mod_notes_and_groups' };
  lines.push(`${t('brain.history.sessions', { count: h.sessions, first: day(h.first), last: day(h.last) })} ${h.place ? t('brain.history.place', { place: h.place[0], of: h.place[1] }) : ''}`);
  if (h.versions.length) lines.push(t('brain.history.versions', { list: h.versions.map((v) => t('brain.history.version', { version: v.version, sessions: v.sessions })).join(', ') }));
  if (h.failed_to_start || h.out_of_memory || h.crashed) lines.push(t('brain.history.bad', { failed: h.failed_to_start, oom: h.out_of_memory, crashed: h.crashed ?? 0 }));
  for (const e of h.errors.slice(0, 4)) {
    lines.push(`${titleOf(e)}: ${t('brain.history.error', { seen: e.seen, on: e.on, first: day(e.first), last: day(e.last) })}${e.stopped ? ` (${t('brain.history.stopped')})` : ''}. ${e.onset ? onsetText(e.onset, nameOf, t) : ''}`);
  }
  h.fixes.forEach((f) => lines.push(fixText(f, nameOf, t)));
  const noteText = open.map((e) => learnedLine(ctx, e, e.first)).join('\n');
  const note = open.length
    ? notesAction(ctx, t('doctorChat.nav.noteIt', { mod: m.name }), [[m.mod_id, noteText]])
    : null;
  return {
    modId: m.mod_id,
    text: open.length ? t('doctorChat.modSummary', { mod: m.name, sessions: h.sessions, count: open.length, title: titleOf(open[0]) }) : t('doctorChat.modSummaryOk', { mod: m.name, sessions: h.sessions }),
    advice: open.length ? (onsetAdvice(open[0].onset, m.mod_id, nameOf, t, open[0].code) ?? fixAdvice(h.fixes, t) ?? undefined) : undefined,
    lines,
    actions: [...base, ...acts(note)],
    source: 'brain_mod_history, mod_notes_and_groups',
  };
};
