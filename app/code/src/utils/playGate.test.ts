import { describe, expect, it } from 'vitest';
import type { GameLaunchMode, HealthIssue, HealthReport, ModInfo } from '../types';
import type { BuildChoice } from '../components/builds/gameBuilds';
import type { UiMode } from './uiMode';
import { gateVersion, launchOnlyIds, memoryShortKey, memoryShortParams, openDraftPackages, opensMonitorAfter, playBlockers, reportForPlay, stopsPlay, waitsOnOpenPackage } from './playGate';

const issue = (code: string, extra: Partial<HealthIssue> = {}): HealthIssue => ({
  severity: 'error',
  state: 'act',
  code,
  mod_id: 'M',
  message: '',
  fixes: [],
  related: [],
  ...extra,
});

describe('playGate', () => {
  it('stops Play for what is true and serious', () => {
    expect(stopsPlay(issue('require_cycle'))).toBe(true);
    expect(stopsPlay(issue('missing_dependency'))).toBe(true);
    expect(stopsPlay(issue('zb_excluded'))).toBe(true);
    expect(stopsPlay(issue('java_link_broken', { severity: 'warning', state: 'recommended', params: { variant: 'failed' } }))).toBe(true);
  });

  it('never stops Play for merges, suspicions or nothing to do', () => {
    expect(stopsPlay(issue('file_conflict', { severity: 'warning', state: 'recommended' }))).toBe(false);
    expect(stopsPlay(issue('java_link_broken', { severity: 'warning', state: 'recommended' }))).toBe(false);
    expect(stopsPlay(issue('zb_excluded', { severity: 'warning', state: 'recommended' }))).toBe(false);
    expect(stopsPlay(issue('require_cycle', { class: { state: 'act', scope: 'mod', certainty: 'suspicion', auto_fix: false } }))).toBe(false);
    expect(stopsPlay(issue('missing_dependency', { state: 'info', severity: 'info' }))).toBe(false);
    expect(playBlockers([issue('require_cycle'), issue('file_conflict')]).map((i) => i.code)).toEqual(['require_cycle']);
  });
});

describe('gateVersion', () => {
  const choice = (kind: BuildChoice['kind'], version: string | null, data: BuildChoice['data'] = 'normal'): BuildChoice => ({
    key: 'k', kind, version, branch: 'public', build_id: null, dir: 'd', data, data_dir: '', problem: null,
  });
  it('asks for the frozen build when it differs from the installed one', () => {
    expect(gateVersion(choice('frozen', '42.22.3'), '42.23')).toBe('42.22.3');
  });
  it('keeps Steam\'s path for the same build, Steam, or no choice', () => {
    expect(gateVersion(choice('frozen', '42.23.1'), '42.23')).toBeNull();
    expect(gateVersion(choice('steam', '42.23'), '42.23')).toBeNull();
    expect(gateVersion(null, '42.23')).toBeNull();
    expect(gateVersion(choice('frozen', null), '42.23')).toBeNull();
  });
});

describe('reportForPlay', () => {
  const choice = (kind: BuildChoice['kind'], version: string | null): BuildChoice => ({
    key: 'k', kind, version, branch: 'public', build_id: null, dir: 'd', data: 'normal', data_dir: '', problem: null,
  });
  const steam = { game_version: '42.23', issues: [issue('require_cycle')] } as unknown as HealthReport;
  const frozen = { game_version: '42.22.3', issues: [] } as unknown as HealthReport;
  it('is the chosen build\'s report when Play asks on another build, else the profile\'s', async () => {
    const asked: string[] = [];
    const forVersion = async (v: string) => {
      asked.push(v);
      return frozen;
    };
    expect(await reportForPlay(choice('frozen', '42.22.3'), steam, forVersion)).toBe(frozen);
    expect(await reportForPlay(choice('steam', '42.23'), steam, forVersion)).toBe(steam);
    expect(await reportForPlay(null, steam, forVersion)).toBe(steam);
    expect(asked).toEqual(['42.22.3']);
  });
  it('reads no build report for a build Play does not ask on: a pre-release or one with a problem', async () => {
    const asked: string[] = [];
    const forVersion = async (v: string) => {
      asked.push(v);
      return frozen;
    };
    expect(await reportForPlay({ ...choice('frozen', '42.24.0'), data: 'prerelease' }, steam, forVersion)).toBe(steam);
    expect(await reportForPlay({ ...choice('frozen', '42.22.3'), problem: 'missing' } as BuildChoice, steam, forVersion)).toBe(steam);
    expect(asked).toEqual([]);
  });
  it('falls back to the profile\'s report when the build\'s cannot be read', async () => {
    expect(await reportForPlay(choice('frozen', '42.22.3'), steam, async () => null)).toBe(steam);
  });
});

describe('memoryShortParams', () => {
  it('tells free, needed and java memory in GB', () => {
    expect(memoryShortParams({ free_mb: 12288, xmx_mb: 10240, needed_mb: 14336, short: true })).toEqual({ free: '12.0', need: '14.0', xmx: '10.0' });
  });
  it('tells the peak the list reached when that is what is needed', () => {
    const peak = { free_mb: 12288, xmx_mb: 10240, needed_mb: 21299, peak_mb: 21299, short: true };
    expect(memoryShortKey(peak)).toBe('app.launch.memoryShortPeak');
    expect(memoryShortParams(peak).need).toBe('20.8');
    expect(memoryShortKey({ ...peak, needed_mb: 14336, peak_mb: 9000 })).toBe('app.launch.memoryShort');
    expect(memoryShortKey({ ...peak, needed_mb: 14336, peak_mb: null })).toBe('app.launch.memoryShort');
  });
});

const mod = (mod_id: string, extra: Partial<ModInfo> = {}): ModInfo => ({ mod_id, name: mod_id, dependencies: [], enabled: true, ...extra }) as ModInfo;

describe('the open package gate', () => {
  const draft = mod('Z_PZModStudio_MergedPatch', { is_packaged: false, enabled: false });
  const closed = mod('Z_PZModStudio_Other', { is_packaged: true });
  const cases: [string, ModInfo[], string[], boolean][] = [
    ['nothing of the Studio', [mod('A'), mod('B')], [], false],
    ['a package being edited, none published on', [mod('A'), draft], ['Z_PZModStudio_MergedPatch'], true],
    ['a package being edited beside a published one on', [draft, closed], ['Z_PZModStudio_MergedPatch'], false],
    ['the published one switched off', [draft, { ...closed, enabled: false }], ['Z_PZModStudio_MergedPatch'], true],
    ['packaged unknown is not a draft', [mod('Z_PZModStudio_X')], [], false],
    ['the bridge never counts', [mod('Z_PZModStudio_Bridge', { is_packaged: false })], [], false],
    ['a carrier never counts', [mod('Z_PZModStudio_Carrier1', { is_packaged: false })], [], false],
    ['a published bridge does not lift the gate', [draft, mod('Z_PZModStudio_Bridge', { is_packaged: true })], ['Z_PZModStudio_MergedPatch'], true],
    ['a published carrier does not lift the gate', [draft, mod('Z_PZModStudio_Carrier1', { is_packaged: true })], ['Z_PZModStudio_MergedPatch'], true],
  ];
  it.each(cases)('%s', (_, mods, drafts, waits) => {
    expect(openDraftPackages(mods).map((m) => m.mod_id)).toEqual(drafts);
    expect(waitsOnOpenPackage(mods)).toBe(waits);
  });
});

describe('the Monitor after a launch', () => {
  const cases: [GameLaunchMode, UiMode, boolean][] = [
    ['DEBUG_FULLSCREEN', 'advanced', true],
    ['DEBUG_WINDOWED', 'advanced', true],
    ['MONITORED', 'advanced', true],
    ['WINDOWED', 'advanced', true],
    ['NORMAL', 'advanced', false],
    ['NORMAL_FULLSCREEN', 'advanced', false],
    ['NORMAL_WINDOWED', 'advanced', false],
    ['DEBUG_FULLSCREEN', 'simple', false],
    ['MONITORED', 'simple', false],
  ];
  it.each(cases)('%s in %s: %s', (mode, ui, opens) => {
    expect(opensMonitorAfter(mode, ui)).toBe(opens);
  });
});

describe('launch with only this mod', () => {
  it('takes the mod, the bridge and what it requires, through requirements of requirements', () => {
    const mods = [mod('A', { dependencies: ['B'] }), mod('B', { dependencies: ['C'] }), mod('C'), mod('D')];
    expect([...launchOnlyIds(mods, 'A')].sort()).toEqual(['A', 'B', 'C', 'Z_PZModStudio_Bridge']);
  });
  it('finds a requirement named by the last part of a longer id', () => {
    const mods = [mod('A', { dependencies: ['B'] }), mod('pack/B')];
    expect([...launchOnlyIds(mods, 'A')].sort()).toEqual(['A', 'Z_PZModStudio_Bridge', 'pack/B']);
  });
  it('stops on a cycle and skips a requirement not installed', () => {
    const mods = [mod('A', { dependencies: ['B', 'missing'] }), mod('B', { dependencies: ['A'] })];
    expect([...launchOnlyIds(mods, 'A')].sort()).toEqual(['A', 'B', 'Z_PZModStudio_Bridge']);
  });
});
