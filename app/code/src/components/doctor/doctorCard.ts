import type { TFunction } from 'i18next';
import type { StudioPathsUI } from '../settings/SettingsModule';
import type { BrainOverview, ModInfo, ModMeta } from '../../types';
import type { FeedbackTarget } from '../../services/doctorMemory';
import { TauriService } from '../../services/tauri';
import { noteChange } from '../../services/changes';
import { cardText } from '../../i18n/backendText';
import { day } from '../../utils/brain';

export interface DoctorAction {
  label: string;
  kind: 'nav' | 'change';
  run: () => Promise<string | void>;
}

export interface DoctorCard {
  text: string;
  advice?: string;
  lines?: string[];
  actions?: DoctorAction[];
  source?: string;
  judge?: FeedbackTarget;
}

export interface DoctorCtx {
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

type Call = { tool: string; args: Record<string, unknown> };
interface Undo {
  label: string;
  calls: Call[];
  toggle?: string;
}

const stack: Undo[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export const doctorUndo = {
  last: (): Undo | undefined => stack[stack.length - 1],
  push: (u: Undo) => {
    stack.push(u);
    emit();
  },
  pop: () => {
    stack.pop();
    emit();
  },
  subscribe: (fn: () => void) => {
    subs.add(fn);
    return () => void subs.delete(fn);
  },
};

const runCalls = async (ctx: DoctorCtx, calls: Call[]) => {
  for (const c of calls) await TauriService.doctorTool(c.tool, { user_zomboid_dir: ctx.paths.user_zomboid_dir, ...c.args }, true);
  noteChange('other');
  await ctx.refreshMeta();
};

export const nav = (label: string, run: () => void): DoctorAction => ({ label, kind: 'nav', run: async () => run() });

export const change = (ctx: DoctorCtx, label: string, calls: Call[], inverse?: Call[]): DoctorAction => ({
  label,
  kind: 'change',
  run: async () => {
    await runCalls(ctx, calls);
    if (inverse) doctorUndo.push({ label, calls: inverse });
    return ctx.t('doctorChat.done');
  },
});

export const undoLast = async (ctx: DoctorCtx) => {
  const last = doctorUndo.last();
  if (!last) return;
  doctorUndo.pop();
  if (last.toggle) ctx.onToggleMod?.(last.toggle);
  if (last.calls.length) await runCalls(ctx, last.calls);
};

export const showMod = (ctx: DoctorCtx, m: ModInfo | undefined): DoctorAction | null =>
  m && ctx.onShowInModList ? nav(ctx.t('doctorChat.nav.showInList', { mod: m.name }), () => ctx.onShowInModList?.(m.mod_id)) : null;

export const toggle = (ctx: DoctorCtx, m: ModInfo, on: boolean): DoctorAction | null => {
  if (!ctx.onToggleMod) return null;
  const label = ctx.t(on ? 'doctorChat.nav.enable' : 'doctorChat.nav.disable', { mod: m.name });
  return {
    label,
    kind: 'change',
    run: async () => {
      const now = ctx.modsNow().find((x) => x.mod_id === m.mod_id);
      if (now && now.enabled !== on) {
        ctx.onToggleMod?.(m.mod_id);
        doctorUndo.push({ label, calls: [], toggle: m.mod_id });
      }
      return ctx.t('doctorChat.done');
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
