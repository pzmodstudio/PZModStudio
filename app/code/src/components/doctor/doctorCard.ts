import type { SuggestedGroup } from '../../utils/doctorPick';
import type { TFunction } from 'i18next';
import type { StudioPathsUI } from '../settings/SettingsModule';
import type { BrainOverview, ModInfo, ModMeta } from '../../types';
import { applyDoctor, toggleDoctor, type Scope } from './doctorActions';
import { cardText } from '../../i18n/backendText';
import { day } from '../../utils/brain';

export interface DoctorAction {
  label: string;
  kind: 'nav' | 'change';
  run: () => Promise<string | void | null>;
}

export interface DoctorCard {
  text: string;
  advice?: string;
  lines?: string[];
  actions?: DoctorAction[];
  source?: string;
  modId?: string;
  suggestions?: SuggestedGroup[];
}

export interface DoctorCtx {
  scope?: Scope;
  paths: StudioPathsUI;
  mods: ModInfo[];
  modsNow: () => ModInfo[];
  overview: BrainOverview | null;
  meta: ModMeta | null;
  nameOf: (id: string) => string;
  t: TFunction;
  refreshMeta: () => Promise<void>;
  show: (card: DoctorCard) => void;
  onShowInModList?: (modId: string) => void;
  onToggleMod?: (modId: string) => void;
  onOpenSection?: (section: 'mods' | 'game' | 'server') => void;
  onModsChanged?: () => void;
}

export const nav = (label: string, run: () => void): DoctorAction => ({ label, kind: 'nav', run: async () => run() });

export function annotation(ctx: DoctorCtx, label: string, details: string[], value: Record<string, unknown>) {
  if (!ctx.scope) throw new Error(ctx.t('execution.failed'));
  return applyDoctor(ctx.t, ctx.scope, label, [label, ...details], 'doctor_annotation_cmd', { annotation: value }, ctx.refreshMeta);
}

export const notesAction = (ctx: DoctorCtx, label: string, rows: [string, string][]): DoctorAction => ({
  label,
  kind: 'change',
  run: async () => {
    const entries = rows.map(([id, text]) => [id, ctx.meta?.studio_notes?.[id] ?? '', text]);
    const folder = await annotation(ctx, label, [ctx.t('execution.notes'), ...entries.map(([id, was, text]) => id + '\n' + (was ? was + ' → ' : '') + text)], { kind: 'notes', entries });
    return folder ? ctx.t('execution.saved') + ' ' + folder : null;
  },
});

export const showMod = (ctx: DoctorCtx, m: ModInfo | undefined): DoctorAction | null =>
  m && ctx.onShowInModList ? nav(ctx.t('doctorChat.nav.showInList', { mod: m.name }), () => ctx.onShowInModList?.(m.mod_id)) : null;

export const toggle = (ctx: DoctorCtx, m: ModInfo, on: boolean): DoctorAction | null => {
  if (!ctx.onToggleMod) return null;
  const label = ctx.t(on ? 'doctorChat.nav.enable' : 'doctorChat.nav.disable', { mod: m.name });
  return {
    label,
    kind: 'change',
    run: async () => {
      if (!ctx.scope || !ctx.onModsChanged) throw new Error(ctx.t('execution.failed'));
      const folder = await toggleDoctor(ctx.t, ctx.scope, ctx.modsNow(), m.mod_id, on, ctx.onModsChanged);
      return folder ? ctx.t('execution.saved') + ' ' + folder : null;
    },
  };
};

export const openSection = (ctx: DoctorCtx, section: 'mods' | 'game' | 'server', label: string): DoctorAction | null =>
  ctx.onOpenSection ? nav(label, () => ctx.onOpenSection?.(section)) : null;

export const acts = (...a: (DoctorAction | null)[]) => a.filter((x): x is DoctorAction => !!x);

export const titleOf = (i: { code: string; params: Record<string, string>; title: string }) =>
  cardText({ code: i.code, params: i.params, title: i.title, explanation: '', recommended_action: '' }, 'title');

export const learnedLine = (ctx: DoctorCtx, e: { code: string; params: Record<string, string>; title: string; seen: number; on: number }, first: number) =>
  ctx.t('doctorChat.learnedNote', { title: titleOf(e), seen: e.seen, on: e.on, first: day(first) });
