import { invoke } from '@tauri-apps/api/core';
import type { StudioPathsUI } from '../components/settings/SettingsModule';
import type { BrainErrorBrief, BrainFixRecord } from '../types';
import { DidItWork } from './didItWork';

export type Answer = 'yes' | 'no' | 'unsure';
export type Confidence = 'sure' | 'likely' | 'guess';

export interface FeedbackTarget {
  kind: 'observation' | 'finding' | 'card' | 'suspect' | 'fix' | 'step';
  code: string;
  mod_id: string;
  key?: string | null;
  title?: string | null;
  extra?: Record<string, string>;
}

export interface Feedback {
  at: number;
  target: FeedbackTarget;
  answer: Answer | '';
  sessions: string[];
  app_version: string;
}

export interface FollowUp {
  fix: BrainFixRecord;
  verdict: string;
  after: number;
  after_bad: number;
  before_bad: number;
}

export interface Lesson {
  id: string;
  kind: 'error' | 'fix';
  mod_id: string;
  since: number;
  until?: number | null;
  code: string;
  title: string;
  key?: string | null;
  params: Record<string, string>;
  action: string;
  verdict: string;
  sessions: number;
  bad: number;
  confidence: Confidence;
  fixed_by?: string | null;
  player?: string | null;
  text: string;
}

export interface JournalEntry {
  id: string;
  at: number;
  lesson: string;
  mod_id: string;
  was: string;
  now: string;
  was_confidence: string;
  now_confidence: Confidence;
  sessions_was: number;
  sessions_now: number;
}

export interface DiaryEdit {
  text?: string | null;
  deleted: boolean;
  at: number;
}

export interface DiaryView {
  lessons: Lesson[];
  journal: JournalEntry[];
  edits: Record<string, DiaryEdit>;
}

export interface AwayLine {
  since: number;
  sessions: number;
  went_badly: number;
  new_errors: BrainErrorBrief[];
  worked: string[];
  not_worked: string[];
  updated: number;
  confidence: Confidence;
}

export const targetId = (t: FeedbackTarget): string => [t.kind, t.code, t.mod_id, t.key ?? '', t.extra?.fix_at ?? ''].join('|');

const caches = new Map<string, Promise<Map<string, Feedback>>>();
const listeners = new Set<() => void>();

const call = async <T,>(cmd: string, args: Record<string, unknown>, fallback: T): Promise<T> => {
  try {
    return await invoke<T>(cmd, args);
  } catch {
    return fallback;
  }
};

export const DoctorMemory = {
  feedback: async (paths: StudioPathsUI): Promise<Map<string, Feedback>> => {
    const key = paths.user_zomboid_dir ?? '';
    const existing = caches.get(key);
    if (existing) return existing;
    const pending = invoke<Feedback[]>('doctor_feedback_list_cmd', { paths }).then(all => new Map(all.map(f => [targetId(f.target), f] as const))).catch(() => {
      caches.delete(key);
      return new Map<string, Feedback>();
    });
    caches.set(key, pending);
    return pending;
  },
  subscribe: (fn: () => void): (() => void) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  answer: async (paths: StudioPathsUI, target: FeedbackTarget, answer: Answer | ''): Promise<boolean> => {
    if (!(await DidItWork.answer(paths, target, answer))) return false;
    const map = await DoctorMemory.feedback(paths);
    if (answer) map.set(targetId(target), { at: Math.floor(Date.now() / 1000), target, answer, sessions: target.extra?.session ? [target.extra.session] : [], app_version: '' });
    else map.delete(targetId(target));
    listeners.forEach((l) => l());
    return true;
  },
  followUp: (paths: StudioPathsUI) => call<FollowUp | null>('doctor_followup_cmd', { paths }, null),
  followUpShown: (paths: StudioPathsUI, fix: BrainFixRecord) => call<null>('doctor_followup_shown_cmd', { paths, fix }, null),
  diary: (paths: StudioPathsUI, rebuild = false) => call<DiaryView | null>('doctor_diary_cmd', { paths, rebuild }, null),
  editDiary: (paths: StudioPathsUI, id: string, text: string | null, deleted: boolean) =>
    call<boolean>('doctor_diary_edit_cmd', { paths, id, text, deleted }, false),
  away: (paths: StudioPathsUI) => call<AwayLine | null>('doctor_away_cmd', { paths }, null),
};
