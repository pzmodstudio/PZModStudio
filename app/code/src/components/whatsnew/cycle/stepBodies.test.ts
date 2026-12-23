import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Cycle, CycleStep, CycleView } from './cycleApi';
import type { StudioPathsUI } from '../../settings/SettingsModule';

vi.mock('@tauri-apps/api/core', () => ({ invoke: () => new Promise(() => undefined) }));
vi.mock('@tauri-apps/api/event', () => ({ listen: () => Promise.resolve(() => undefined) }));
vi.mock('../../../services/jobs', () => ({ useJobs: () => [], JobsApi: { cancel: () => Promise.resolve() } }));

const { AfterStep } = await import('./AfterStep');
const { PrepareStep } = await import('./PrepareStep');
const { KeepBatch } = await import('./KeepBatch');

const paths = { is_valid: true, user_zomboid_dir: 'C:/Z', pz_install_dir: 'C:/G', workshop_dir: 'C:/W', mod_list_ini_path: 'C:/Z/mods/default.txt' } as unknown as StudioPathsUI;
const facts = { events: [], installed_version: '42.23.0', steam_branch: 'public', pre_release_active: false, pre_release_version: null, frozen: [], keep_missing: 0, data_ready: false, marks: {} };
const view: CycleView = {
  cycles: [],
  facts,
  readiness: { target: '42.24', checked_at: 1, total: 40, now: 36, before: null, before_at: null, newly: [], lost: [], ships: [] },
  doctor: null,
  after: { from: '42.22', to: '42.23', sessions_before: 3, sessions_after: 2, broke: ['A'], fixed: [], still: [], quiet: 4, not_played: 1 },
  game_running: false,
};
const step = (id: string): CycleStep => ({ id, state: 'current', reason: null });
const update: Cycle = { key: 'u', kind: 'game_update', version: '42.23.0', at: 1, phase: 'after', current: 'doctor', done: false, steps: [] };
const nameOf = (id: string) => id;
const render = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(el);

describe('the cycle step bodies render on their own, outside Stepper and GameCycles', () => {
  for (const id of ['update', 'doctor', 'summary', 'clean']) {
    it(`AfterStep ${id}`, () => {
      const html = render(createElement(AfterStep, { cycle: update, step: step(id), view, builds: null, paths, nameOf, onChanged: () => undefined }));
      expect(html).toContain(`whatsNew.cycle.why.${id}`);
    });
  }
  for (const id of ['freeze', 'ready', 'keep', 'switch', 'data', 'play']) {
    it(`PrepareStep ${id}`, () => {
      const html = render(createElement(PrepareStep, { step: step(id), view, builds: null, paths, nameOf, onChanged: () => undefined }));
      expect(html).toContain(`whatsNew.cycle.why.${id}`);
    });
  }
  it('KeepBatch', () => {
    expect(render(createElement(KeepBatch, { paths, onDone: () => undefined }))).toContain('whatsNew.cycle.reading');
  });
});
