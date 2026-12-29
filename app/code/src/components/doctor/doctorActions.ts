import { recordDoctorAction } from '../../services/doctorFollowThrough';
import { invoke } from '@tauri-apps/api/core';
import type { TFunction } from 'i18next';
import { ask, inform } from '../common/ask';
import { noteChange } from '../../services/changes';
import type { ModInfo } from '../../types';
import { planToggle, applyPlan } from '../../utils/planner';

export type Scope = { id: string; name: string; dir: string };
type Ticket = { folder: string; label: string; metadata: boolean };
type Command = 'doctor_annotation_cmd' | 'doctor_toggle_cmd' | 'apply_doctor_plan_cmd';
const entries = new Map<string, Ticket>();
const revisions = new Map<string, symbol>();
const readers = new Set<() => void>();

function publish(id: string, value?: Ticket | null) {
  revisions.delete(id);
  if (value) entries.set(id, value);
  else entries.delete(id);
  readers.forEach(fn => fn());
}
const key = (scope: Scope) => JSON.stringify([scope.dir, scope.id]);
const listeners = new Set<(undo: boolean) => void>();
let running = false;

export const doctorUndo = {
  last: (scope: Scope) => entries.get(key(scope)),
  watch: (fn: () => void) => {
    readers.add(fn);
    return () => { readers.delete(fn); };
  },
  load: async (scope: Scope) => {
    const id = key(scope);
    const version = Symbol();
    revisions.set(id, version);
    try {
      const value = await invoke<Ticket | null>('doctor_history_cmd', { profile: scope.id });
      if (revisions.get(id) === version) publish(id, value);
    } catch (e) {
      if (revisions.get(id) !== version) return;
      publish(id);
      throw e;
    }
  },
  subscribe: (fn: (undo: boolean) => void) => {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

function explain(t: TFunction, error: unknown) {
  const reason = String(error);
  if (reason.includes('doctor_history_invalid')) return t('execution.unavailable', { folder: 'DoctorPlans' });
  if (reason.startsWith('restored ')) return t('execution.restored') + ' ' + reason.slice(9);
  if (reason.startsWith('inspect_backup ')) return t('execution.inspect') + ' ' + reason.slice(15);
  return t('execution.failed') + (reason.includes('plan_changed') ? '' : ' · ' + reason);
}

async function transact(t: TFunction, scope: Scope, label: string, details: string[], command: Command | 'undo_doctor_change_cmd', payload: Record<string, unknown>, refresh: () => void | Promise<void>, valid: () => boolean) {
  if (running) throw new Error(t('execution.busy'));
  running = true;
  const undo = command === 'undo_doctor_change_cmd';
  try {
    const confirmed = await ask({
      title: undo ? t('doctorAsk.undo', { what: label }) : t('execution.confirm'),
      body: [scope.name, ...details, t(command === 'apply_doctor_plan_cmd' ? 'execution.scope' : undo ? 'execution.revert' : 'execution.card')].join('\n'),
      confirm: t(undo ? 'execution.restore' : 'execution.apply'),
    });
    if (!confirmed) return null;
    if (!valid()) throw new Error(t('execution.failed'));
    const folder = await invoke<string>(command, { profile: scope.id, ...(undo ? {} : { label }), ...payload }).catch(e => { throw new Error(explain(t, e)); });
    recordDoctorAction(scope, command, payload, label, folder);
    if (undo) {
      publish(key(scope));
      await doctorUndo.load(scope).catch(() => inform(t('execution.unavailable', { folder: 'DoctorPlans' })));
    } else {
      publish(key(scope), { folder, label, metadata: command === 'doctor_annotation_cmd' });
    }
    listeners.forEach(fn => fn(undo));
    try {
      noteChange('other');
      await refresh();
    } catch {
      await inform(t('execution.refresh'));
    }
    return folder;
  } finally {
    running = false;
  }
}

export function applyDoctor(t: TFunction, scope: Scope, label: string, details: string[], command: Command, payload: Record<string, unknown>, refresh: () => void | Promise<void>, valid = () => true) {
  return transact(t, scope, label, details, command, payload, refresh, valid);
}

export async function undoLast(t: TFunction, scope: Scope, refresh: (metadata: boolean) => void | Promise<void>) {
  const last = doctorUndo.last(scope);
  if (!last) return null;
  return transact(t, scope, last.label, [last.label, last.folder], 'undo_doctor_change_cmd', { folder: last.folder }, () => refresh(last.metadata), () => doctorUndo.last(scope) === last);
}

export function togglePreview(mods: ModInfo[], target: string, enable: boolean) {
  const plan = planToggle(mods, target);
  if (!plan || plan.enable !== enable || plan.blocked.length || plan.missing.length || (enable && (plan.target.not_installed || plan.target.loadable_on_installed_build === false))) return null;
  const active = (list: ModInfo[]) => list.filter(m => m.enabled).map(m => m.mod_id);
  const current = active(mods);
  const expected = active(applyPlan(mods, plan, true, false));
  const changed = (id: string) => current.includes(id) !== expected.includes(id);
  if ([...current, ...expected].some(id => changed(id) && id.startsWith('Z_PZModStudio_'))) return null;
  return { current, expected, target, ids: (enable ? expected : current).filter(changed) };
}

export function toggleDoctor(t: TFunction, scope: Scope, mods: ModInfo[], target: string, enable: boolean, refresh: () => void | Promise<void>) {
  const next = togglePreview(mods, target, enable);
  if (!next) throw new Error(t('execution.manualMod'));
  const { ids, ...payload } = next;
  const line = (id: string) => t(enable ? 'doctorChat.nav.enable' : 'doctorChat.nav.disable', { mod: mods.find(m => m.mod_id === id)?.name + ' [' + id + ']' });
  return applyDoctor(t, scope, line(target), ids.map(line), 'doctor_toggle_cmd', payload, refresh);
}
