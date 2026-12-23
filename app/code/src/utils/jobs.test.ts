import { describe, expect, it } from 'vitest';
import { cancelView, endNotice, jobAmount, jobCurrent, jobHeading, jobProgress, listedJobs, mergeJob, trayJobs, visibleJobs, STEP_KINDS, StudioJob } from './jobs';

const OLD_STEPS = ['measuring', 'preparing', 'copying', 'recheck', 'switching', 'keep', 'read_old', 'read_new', 'compare', 'mod_calls', 'rules'];
const NEW_STEPS = ['listing', 'scanning', 'reading_game', 'checking', 'finding_maps', 'drawing', 'staging', 'writing', 'activating', 'weighing', 'first_trial', 'getting_ready', 'launching', 'copying_files', 'creating_item', 'preparing_upload', 'uploading', 'uploading_preview', 'committing'];
import { trayBusy, traySlots } from './taskbar';

const t = (key: string, o?: Record<string, unknown>) => (o ? `${key}:${JSON.stringify(o)}` : key);

const job = (over: Partial<StudioJob>): StudioJob => ({
  id: 'a',
  kind: 'freeze',
  title: '42.22.2',
  from: 'D:\\Steam\\common\\ProjectZomboid',
  to: 'D:\\Steam\\PZModStudio_GameBuilds\\42.22.2',
  bytes_done: 0,
  bytes_total: 0,
  files_done: 0,
  files_total: 0,
  steps_done: 0,
  steps_total: 0,
  state: 'running',
  cancellable: true,
  cancel_note: 'nothing',
  no_cancel: null,
  cancel_asked: false,
  error: null,
  started: 100,
  ended: null,
  current: '',
  quiet: false,
  ...over,
});

describe('job rows', () => {
  it('measures by steps for a batch, else bytes, else files; unknown stays unknown', () => {
    expect(jobProgress(job({ steps_total: 4, steps_done: 1, bytes_total: 100, bytes_done: 90 }))).toBe(0.25);
    expect(jobProgress(job({ bytes_total: 200, bytes_done: 50 }))).toBe(0.25);
    expect(jobProgress(job({ files_total: 10, files_done: 5 }))).toBe(0.5);
    expect(jobProgress(job({}))).toBeNull();
    expect(jobProgress(job({ state: 'failed', bytes_total: 10, bytes_done: 5 }))).toBeNull();
    expect(jobProgress(job({ state: 'done' }))).toBe(1);
  });

  it('says only the amounts it knows', () => {
    expect(jobAmount(job({ bytes_total: 2 * 1048576, bytes_done: 1048576 }), t)).toBe('1.0 MB / 2.0 MB');
    expect(jobAmount(job({ steps_total: 3, steps_done: 1, bytes_done: 1048576 }), t)).toBe('1.0 MB · jobs.steps:{"done":1,"total":3}');
    expect(jobAmount(job({}), t)).toBe('');
  });

  it('offers a stop only to a running job that can stop', () => {
    expect(cancelView(job({}))).toBe('button');
    expect(cancelView(job({ cancel_asked: true }))).toBe('asked');
    expect(cancelView(job({ cancellable: false, no_cancel: 'half_copy' }))).toBe('cannot');
    expect(cancelView(job({ state: 'done' }))).toBeNull();
  });

  it('keeps the newest of a job, running first, and drops what ended over a day ago', () => {
    let list = mergeJob([], job({ id: 'old', state: 'done', started: 1, ended: 2 }));
    list = mergeJob(list, job({ id: 'a', started: 50 }));
    list = mergeJob(list, job({ id: 'a', started: 50, bytes_done: 7 }));
    expect(list.map((j) => j.id)).toEqual(['a', 'old']);
    expect(list[0].bytes_done).toBe(7);
    expect(visibleJobs(list, 2 + 24 * 3600 + 1).map((j) => j.id)).toEqual(['a']);
  });

  it('a quiet job leaves no row, no notice and no memory after a minute, whatever its end', () => {
    const check = job({ id: 'c', kind: 'mod_check', quiet: true, cancellable: false, started: 100 });
    expect(endNotice(check, { ...check, state: 'done', ended: 105 })).toBeNull();
    expect(endNotice(check, { ...check, state: 'failed', ended: 105 })).toBeNull();
    expect(endNotice(job({}), job({ state: 'done' }))).toBe('jobs.ended.done');
    expect(endNotice(job({}), job({ state: 'failed' }))).toBe('jobs.ended.failed');
    const done = { ...check, state: 'done' as const, ended: 105 };
    expect(listedJobs([done, check, job({ id: 'z', state: 'done', ended: 105 })]).map((j) => j.id)).toEqual(['c', 'z']);
    expect(visibleJobs([done], 150)).toHaveLength(1);
    expect(visibleJobs([done], 170)).toHaveLength(0);
    expect(visibleJobs([{ ...done, state: 'failed' }], 170)).toHaveLength(0);
    expect(visibleJobs([job({ state: 'failed', ended: 105 })], 170)).toHaveLength(1);
  });
});

describe('jobs in the tray', () => {
  it('puts running jobs first in the tray, with open and cancel only when they act', () => {
    const opened: string[] = [];
    const items = trayJobs(
      [job({ id: 'a', bytes_total: 4, bytes_done: 1 }), job({ id: 'b', kind: 'player2', cancellable: false, no_cancel: 'half_copy' }), job({ id: 'c', state: 'done' })],
      t,
      () => opened.push('open'),
      (id) => opened.push(id),
    );
    expect(items.map((i) => i.id)).toEqual(['a', 'b']);
    expect(items[0].progress).toBe(0.25);
    expect(items[0].detail).toContain('42.22.2');
    items[0].onCancel?.();
    expect(opened).toEqual(['a']);
    expect(items[1].onCancel).toBeUndefined();
    expect(items[1].detail).toContain('jobs.noCancel');
    const check = trayJobs([job({ id: 'q', kind: 'mod_check', quiet: true, cancellable: false, from: '', to: '', no_cancel: null })], t);
    expect(check[0].detail).toBe('');
    const slots = traySlots({ download: null, game: null, server: null, notices: { unread: 0, total: 0 }, jobs: items });
    expect(slots[0].kind).toBe('job');
    expect(trayBusy(slots)).toBe(true);
  });
});

describe('the Studio folder move as a job', () => {
  it('names its step in words and keeps other jobs\' names as they are', () => {
    expect(jobCurrent(job({ kind: 'studio_home', current: 'copying' }), t)).toBe('jobs.step.copying:{"defaultValue":"copying"}');
    expect(jobCurrent(job({ current: 'Mod B' }), t)).toBe('Mod B');
  });
  it('words the step of every long task, and keeps a scan\'s mod names as they are', () => {
    for (const kind of STEP_KINDS) expect(jobCurrent(job({ kind, current: 'writing' }), t)).toBe('jobs.step.writing:{"defaultValue":"writing"}');
    expect(jobCurrent(job({ kind: 'merger_package', current: '' }), t)).toBe('');
    expect(jobCurrent(job({ kind: 'mod_check', current: 'Some Mod' }), t)).toBe('Some Mod');
  });
  it('every job kind the backend starts has its heading in every language', () => {
    const files = import.meta.glob('../locales/*.json', { eager: true, import: 'default' }) as Record<string, { jobs: { kind: Record<string, string>; step: Record<string, string> } }>;
    const kinds = ['freeze', 'compat_copy', 'keep_version', 'keep_versions', 'player2', 'prerelease_data', 'game_archive', 'save_backup', 'studio_home', 'doctor_update', 'mod_check', ...STEP_KINDS.slice(3)];
    for (const [name, file] of Object.entries(files)) {
      for (const k of kinds) expect(file.jobs.kind[k], `${name} ${k}`).toBeTruthy();
      for (const s of [...OLD_STEPS, ...NEW_STEPS]) expect(file.jobs.step[s], `${name} ${s}`).toBeTruthy();
    }
    expect(jobHeading(job({ kind: 'studio_home', title: 'D:\\PZModStudio' }), t)).toContain('jobs.kind.studio_home');
  });
});
