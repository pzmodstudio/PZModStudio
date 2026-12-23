import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const answers: Record<string, unknown> = {};
const refused = new Set<string>();
vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(async (cmd: string) => {
    if (refused.has(cmd)) throw new Error(`${cmd} panicked`);
    return cmd in answers ? answers[cmd] : undefined;
  }),
}));

import { BACKEND_ERROR_EVENT, TauriService } from './tauri';

const APP = import.meta.glob(['/src/App.tsx', '/src/hooks/useAwaitedDownloads.ts', '/src/hooks/useBackendEvents.ts', '/src/hooks/useBootstrap.ts', '/src/hooks/usePatchActions.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

const paths = { is_valid: true, user_zomboid_dir: 'Z', mod_list_ini_path: 'L' } as never;
const heard: string[] = [];

describe('a scan that failed is not a scan that found no mods', () => {
  beforeEach(() => {
    heard.length = 0;
    refused.clear();
    answers.take_forgotten_mods_cmd = { unsubscribed: [], gone: [] };
    vi.stubGlobal('window', {
      dispatchEvent: (e: CustomEvent<{ action: string }>) => {
        if (e.type === BACKEND_ERROR_EVENT) heard.push(e.detail.action);
        return true;
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('says null when the backend call fails, and still reports it', async () => {
    refused.add('scan_all_installed_mods_cmd');
    expect(await TauriService.scanAllInstalledMods(paths)).toBeNull();
    expect(heard).toEqual(['Scanning installed mods']);
  });

  it('says an empty list when there are no mods', async () => {
    answers.scan_all_installed_mods_cmd = [];
    expect(await TauriService.scanAllInstalledMods(paths)).toEqual([]);
    expect(heard).toEqual([]);
  });

  it('says the mods it found', async () => {
    answers.scan_all_installed_mods_cmd = [{ id: 'A', name: 'A' }];
    const found = await TauriService.scanAllInstalledMods(paths);
    expect(found?.map((m) => m.mod_id)).toEqual(['A']);
  });
});

describe('the app keeps the old list when a scan failed, and shows zero when it found zero', () => {
  const app = Object.values(APP).join('\n');
  const calls = [...app.matchAll(/scanAllInstalledMods\(/g)];

  it('finds the callers', () => {
    expect(calls.length).toBeGreaterThanOrEqual(8);
  });

  it('no caller treats an empty list as "keep the old one"', () => {
    expect(app).not.toMatch(/allSubscribedMods\.length\s*>\s*0/);
    expect(app).not.toMatch(/scanned\.length\s*>\s*0/);
  });

  it('every caller sets the list only from a scan that gave one', () => {
    const lines = app.split(/\r?\n/);
    const sets = lines.flatMap((line, i) => {
      const m = /setMods\(\[\.\.\.(allSubscribedMods|scanned)\]\)/.exec(line);
      return m ? [{ name: m[1], line, previous: lines[i - 1] }] : [];
    });
    expect(sets.length).toBeGreaterThanOrEqual(8);
    for (const s of sets) {
      const guarded = new RegExp(`if \\(${s.name}\\)`).test(s.line) || new RegExp(`if \\(${s.name}\\) \\{`).test(s.previous);
      const earlyReturn = s.name === 'scanned' && /!scanned\) return;/.test(app);
      expect(guarded || earlyReturn, s.line.trim()).toBe(true);
    }
  });

  it('does not hide a failed scan behind a catch that returns null', () => {
    expect(app).not.toMatch(/scanAllInstalledMods\([^)]*\)\.catch/);
  });
});
