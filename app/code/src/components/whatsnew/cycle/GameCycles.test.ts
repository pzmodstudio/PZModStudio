import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Cycle, CycleView } from './cycleApi';
import type { StudioPathsUI } from '../../settings/SettingsModule';
import { cycleStepKey } from '../../../utils/diagNext';

vi.mock('@tauri-apps/api/core', () => ({ invoke: () => new Promise(() => undefined) }));
vi.mock('@tauri-apps/api/event', () => ({ listen: () => Promise.resolve(() => undefined) }));
vi.mock('../../../services/jobs', () => ({ useJobs: () => [], JobsApi: { cancel: () => Promise.resolve() } }));

const { GameCycles } = await import('./GameCycles');

const paths = { is_valid: true, user_zomboid_dir: 'C:/Z', pz_install_dir: 'C:/G', workshop_dir: 'C:/W', mod_list_ini_path: 'C:/Z/mods/default.txt' } as unknown as StudioPathsUI;
const update: Cycle = {
  key: 'u', kind: 'game_update', version: '42.23.0', at: 1, phase: 'after', current: 'doctor', done: false,
  steps: [{ id: 'update', state: 'done', reason: null }, { id: 'doctor', state: 'current', reason: null }, { id: 'clean', state: 'todo', reason: null }],
};
const view = {
  cycles: [update],
  facts: { events: [], installed_version: '42.23.0', steam_branch: 'public', pre_release_active: false, pre_release_version: null, frozen: [], keep_missing: 0, data_ready: false, marks: {} },
  readiness: null,
  doctor: null,
  after: { from: '42.22', to: '42.23', sessions_before: 3, sessions_after: 2, broke: [], fixed: [], still: [], quiet: 4, not_played: 1 },
  game_running: false,
} as unknown as CycleView;
const render = (nextKey: string | null) =>
  renderToStaticMarkup(createElement(GameCycles, { view, builds: null, paths, nameOf: (id: string) => id, onChanged: () => undefined, nextKey }));

describe('All steps while Next step shows the current cycle step', () => {
  it('draws that step once: the body stays in Next step, All steps points there', () => {
    const html = render(cycleStepKey(update, 'doctor'));
    expect(html).not.toContain('data-object="cycle-step-detail"');
    expect(html).toContain('diag.cycle.inNextStep');
  });

  it('draws the body when Next step shows something else', () => {
    for (const key of [null, cycleStepKey(update, 'clean'), 'issue:x']) {
      const html = render(key);
      expect(html).toContain('data-object="cycle-step-detail"');
      expect(html).not.toContain('diag.cycle.inNextStep');
    }
  });
});
