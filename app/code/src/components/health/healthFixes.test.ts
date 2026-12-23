import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TFunction } from 'i18next';
import { HealthFix, HealthIssue, ModInfo, STUDIO_LINK_MOD_ID } from '../../types';
import type { StudioPathsUI } from '../settings/SettingsModule';

const backend = vi.hoisted(() => ({
  dismissIndexIssue: vi.fn(async () => undefined),
  setShimPatch: vi.fn(async () => 3),
  keepModVersion: vi.fn(async () => ({ mod_name: 'Kept', kept_at: 'then' })),
  openExternalUrl: vi.fn(async () => undefined),
}));
const outside = vi.hoisted(() => ({
  loadCommunityIndex: vi.fn(async () => undefined),
  openRequiredItem: vi.fn(async () => undefined),
  ask: vi.fn(async () => true),
}));
vi.mock('../../services/tauri', () => ({ TauriService: backend, reportBackendError: () => undefined }));
vi.mock('../../services/communityIndex', () => ({ loadCommunityIndex: outside.loadCommunityIndex }));
vi.mock('../../utils/workshopRequirement', () => ({ openRequiredItem: outside.openRequiredItem }));
vi.mock('../common/ask', () => ({ ask: outside.ask }));

import { ACTION_FIXES, FixContext, dispatchFix, offeredFixes, opensOnly } from './healthFixes';

const mod = (mod_id: string, enabled = true, extra: Partial<ModInfo> = {}): ModInfo =>
  ({ mod_id, name: mod_id, enabled, dependencies: [], load_order_index: 0, ...extra }) as unknown as ModInfo;
const issue = (code: string, fixes: HealthFix[] = [], extra: Partial<HealthIssue> = {}): HealthIssue =>
  ({ code, severity: 'warning', mod_id: 'Uses', message: '', fixes, related: [], ...extra }) as unknown as HealthIssue;
const paths = { pz_install_dir: 'pz', workshop_dir: 'ws', user_zomboid_dir: 'zomboid' } as StudioPathsUI;
const list = [mod('Lib'), mod('Uses', true, { dependencies: ['Lib'] }), mod('Off', false), mod('A'), mod('B'), mod(STUDIO_LINK_MOD_ID)];

type Call = [string, ...unknown[]];
type Harness = { ctx: FixContext; started: ReturnType<typeof vi.fn>; result: () => Promise<boolean | undefined>; calls: () => Call[] };

const harness = (): Harness => {
  let ran: Promise<boolean> | undefined;
  const started = vi.fn();
  const own = {
    say: vi.fn(),
    onRecheck: vi.fn(),
    onApplyModList: vi.fn(),
    onOpenMerger: vi.fn(),
    onUpdatePatch: vi.fn(async () => 'Z_PZModStudio_Pkg' as string | false),
    onOpenInBrowser: vi.fn(),
    onSearchInBrowser: vi.fn(),
    mergeFiles: vi.fn(async () => true),
    makeCompatibleCopy: vi.fn(async () => true),
    removeCompatibleCopy: vi.fn(async () => true),
    removeFromPackage: vi.fn(async () => true),
    adoptCopies: vi.fn(async (folders: string[]) => folders),
    recopyAll: vi.fn(async (ids: string[]) => ids),
  };
  const ctx: FixContext = {
    ...own,
    paths,
    mods: list,
    t: ((key: string, opts?: object) => (opts ? `${key} ${JSON.stringify(opts)}` : key)) as unknown as TFunction,
    nameOf: (id: string) => `name:${id}`,
    run: vi.fn((go) => {
      ran = Promise.resolve(go(started));
    }),
  };
  const spies: Record<string, ReturnType<typeof vi.fn>> = { ...own, ...backend, ...outside };
  return {
    ctx,
    started,
    result: async () => ran,
    calls: () =>
      Object.entries(spies)
        .flatMap(([name, spy]) => spy.mock.invocationCallOrder.map((order, i) => ({ order, call: [name, ...spy.mock.calls[i]] as Call })))
        .sort((a, b) => a.order - b.order)
        .map((c) => c.call),
  };
};

const enabledIds = (mods: unknown) => (mods as ModInfo[]).filter((m) => m.enabled).map((m) => m.mod_id);
const order = (mods: unknown) => (mods as ModInfo[]).map((m) => m.mod_id);

interface Case {
  fix: HealthFix;
  issue?: HealthIssue;
  viaRun: boolean;
  applied?: boolean;
  calls: (c: Call[]) => void;
}

const cases: Record<HealthFix['action'], Case> = {
  enable_mod: {
    fix: { action: 'enable_mod', mod_id: 'Off' },
    viaRun: true,
    applied: true,
    calls: ([apply, said, ...rest]) => {
      expect(apply[0]).toBe('onApplyModList');
      expect(enabledIds(apply[1])).toContain('Off');
      expect(said).toEqual(['say', 'health.switchedOn {"name":"name:Off"}']);
      expect(rest).toEqual([]);
    },
  },
  disable_mod: {
    fix: { action: 'disable_mod', mod_id: 'Lib' },
    viaRun: true,
    applied: true,
    calls: ([asked, apply, said, ...rest]) => {
      expect(asked).toEqual(['ask', 'health.confirmDisableWithUsers {"name":"name:Lib","users":"Uses"}']);
      expect(apply[0]).toBe('onApplyModList');
      expect(enabledIds(apply[1])).not.toContain('Lib');
      expect(enabledIds(apply[1])).not.toContain('Uses');
      expect(said).toEqual(['say', 'health.switchedOffWithUsers {"name":"name:Lib","users":"Uses"}']);
      expect(rest).toEqual([]);
    },
  },
  move_before: {
    fix: { action: 'move_before', mod_id: 'B', before: 'A' },
    viaRun: true,
    applied: true,
    calls: ([apply, said, ...rest]) => {
      expect(apply[0]).toBe('onApplyModList');
      expect(order(apply[1]).indexOf('B')).toBeLessThan(order(apply[1]).indexOf('A'));
      expect(said).toEqual(['say', 'health.nowLoadsBefore {"moved":"name:B","anchor":"name:A"}']);
      expect(rest).toEqual([]);
    },
  },
  remove_from_list: {
    fix: { action: 'remove_from_list', entry: 'A' },
    viaRun: true,
    applied: true,
    calls: ([apply, said, ...rest]) => {
      expect(apply[0]).toBe('onApplyModList');
      expect(order(apply[1])).not.toContain('A');
      expect(said).toEqual(['say', 'health.outOfList {"entry":"A"}']);
      expect(rest).toEqual([]);
    },
  },
  replace_in_list: {
    fix: { action: 'replace_in_list', entry: 'A', mod_id: 'Off' },
    viaRun: true,
    applied: true,
    calls: ([apply, said, ...rest]) => {
      expect(apply[0]).toBe('onApplyModList');
      expect(order(apply[1])).not.toContain('A');
      expect(enabledIds(apply[1])).toContain('Off');
      expect(said).toEqual(['say', 'health.replaced {"name":"name:Off","entry":"A"}']);
      expect(rest).toEqual([]);
    },
  },
  subscribe_workshop: {
    fix: { action: 'subscribe_workshop', hint: 'Lib' },
    viaRun: false,
    calls: (c) => {
      expect(c).toHaveLength(1);
      expect(c[0].slice(0, 4)).toEqual(['openRequiredItem', 'Uses', 'Lib', list]);
    },
  },
  open_workshop_page: {
    fix: { action: 'open_workshop_page', workshop_id: '123' },
    viaRun: false,
    calls: (c) => expect(c).toEqual([['onOpenInBrowser', '123']]),
  },
  make_compatible_copy: {
    fix: { action: 'make_compatible_copy', mod_id: 'Lib' },
    viaRun: true,
    applied: true,
    calls: (c) => expect(c).toEqual([['makeCompatibleCopy', 'Lib', expect.any(Function)]]),
  },
  keep_version: {
    fix: { action: 'keep_version', mod_id: 'Lib' },
    viaRun: false,
    calls: (c) => expect(c).toEqual([['keepModVersion', paths, 'Lib'], ['say', 'health.keptDone {"name":"Kept","when":"then"}']]),
  },
  remove_compatible_copy: {
    fix: { action: 'remove_compatible_copy', folder: 'Lib_copy' },
    viaRun: true,
    applied: true,
    calls: (c) => expect(c).toEqual([['removeCompatibleCopy', 'Lib_copy', expect.any(Function)]]),
  },
  merge_files: {
    fix: { action: 'merge_files', relative_paths: ['media/lua/a.lua'] },
    viaRun: true,
    applied: true,
    calls: (c) => expect(c).toEqual([['mergeFiles', ['media/lua/a.lua']]]),
  },
  open_in_merger: {
    fix: { action: 'open_in_merger', relative_path: 'media/lua/a.lua' },
    viaRun: false,
    calls: (c) => expect(c).toEqual([['onOpenMerger', 'media/lua/a.lua']]),
  },
  enable_shim_patch: {
    fix: { action: 'enable_shim_patch', name: 'shim' },
    viaRun: true,
    applied: true,
    calls: (c) => expect(c).toEqual([['setShimPatch', 'zomboid', 'shim', true], ['say', 'health.shimOnDone {"name":"shim","count":3}'], ['onRecheck']]),
  },
  remove_from_package: {
    fix: { action: 'remove_from_package', relative_path: 'media/lua/a.lua', package: 'Z_PZModStudio_Pkg' },
    viaRun: true,
    applied: true,
    calls: (c) => expect(c).toEqual([['removeFromPackage', 'Z_PZModStudio_Pkg', 'media/lua/a.lua', expect.any(Function)]]),
  },
  dismiss_known_issue: {
    fix: { action: 'dismiss_known_issue', mod_id: 'Lib', title: 'Broken' },
    viaRun: true,
    applied: true,
    calls: (c) =>
      expect(c).toEqual([['dismissIndexIssue', paths, 'Lib', 'Broken'], ['loadCommunityIndex', paths, true], ['say', 'health.dismissedDone {"name":"name:Lib"}'], ['onRecheck']]),
  },
  adopt_workshop_copy: {
    fix: { action: 'adopt_workshop_copy', folder: 'Lib_hand' },
    viaRun: true,
    applied: true,
    calls: (c) => expect(c).toEqual([['adoptCopies', ['Lib_hand']]]),
  },
  recopy_workshop: {
    fix: { action: 'recopy_workshop', mod_id: 'Lib' },
    viaRun: true,
    applied: true,
    calls: (c) => expect(c).toEqual([['recopyAll', ['Lib']]]),
  },
  update_package: {
    fix: { action: 'update_package', package: 'Z_PZModStudio_Old' },
    viaRun: true,
    applied: true,
    calls: (c) => expect(c).toEqual([['onUpdatePatch', 'Z_PZModStudio_Old'], ['say', 'health.packageUpdated {"name":"name:Z_PZModStudio_Pkg"}'], ['onRecheck']]),
  },
};

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('which calls each fix button makes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    outside.ask.mockResolvedValue(true);
  });

  it.each(Object.entries(cases))('%s', async (_, c) => {
    const h = harness();
    dispatchFix(c.fix, c.issue ?? issue('some_code', [c.fix]), h.ctx);
    expect(h.ctx.run).toHaveBeenCalledTimes(c.viaRun ? 1 : 0);
    const applied = await h.result();
    await flush();
    if (c.viaRun) {
      expect(applied).toBe(c.applied);
      if (!['make_compatible_copy', 'remove_compatible_copy', 'remove_from_package'].includes(c.fix.action)) expect(h.started).toHaveBeenCalledTimes(c.applied ? 1 : 0);
    }
    c.calls(h.calls());
  });

  it('a move on a your-call finding says which version is used now', async () => {
    const h = harness();
    dispatchFix({ action: 'move_before', mod_id: 'B', before: 'A' }, issue('script_definition_conflict'), h.ctx);
    await h.result();
    expect(h.ctx.say).toHaveBeenCalledWith('health.nowUsesVersion {"anchor":"name:A","moved":"name:B"}');
  });

  it('a switch-off answered no changes nothing and is not applied', async () => {
    outside.ask.mockResolvedValue(false);
    const h = harness();
    dispatchFix({ action: 'disable_mod', mod_id: 'A' }, issue('some_code'), h.ctx);
    expect(await h.result()).toBe(false);
    expect(h.started).not.toHaveBeenCalled();
    expect(h.calls()).toEqual([['ask', 'health.confirmDisable {"name":"name:A"}']]);
  });

  it('a list fix already in place is not applied and asks nothing', async () => {
    const h = harness();
    dispatchFix({ action: 'enable_mod', mod_id: 'A' }, issue('some_code'), h.ctx);
    expect(await h.result()).toBe(false);
    expect(h.calls()).toEqual([]);
  });

  it('a mod that must stay on is never switched off', async () => {
    const h = harness();
    dispatchFix({ action: 'disable_mod', mod_id: STUDIO_LINK_MOD_ID }, issue('some_code'), h.ctx);
    expect(await h.result()).toBe(false);
    expect(h.calls()).toEqual([]);
  });

  it('a failed package update says so and is not applied', async () => {
    const h = harness();
    h.ctx.onUpdatePatch = vi.fn(async () => false as const);
    dispatchFix({ action: 'update_package', package: 'Z_PZModStudio_Old' }, issue('some_code'), h.ctx);
    expect(await h.result()).toBe(false);
    expect(h.ctx.say).toHaveBeenCalledWith('health.packageUpdateFailed');
  });

  it('without the Explore screen, a Workshop page opens in the browser', async () => {
    const h = harness();
    h.ctx.onOpenInBrowser = undefined;
    dispatchFix({ action: 'open_workshop_page', workshop_id: '123' }, issue('some_code'), h.ctx);
    expect(backend.openExternalUrl).toHaveBeenCalledWith('https://steamcommunity.com/sharedfiles/filedetails/?id=123');
  });

  it('a disk fix hands its started mark to the action, which calls it after its question', async () => {
    const h = harness();
    dispatchFix({ action: 'make_compatible_copy', mod_id: 'Lib' }, issue('some_code'), h.ctx);
    await h.result();
    const [, started] = (h.ctx.makeCompatibleCopy as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(started).toBe(h.started);
  });
});

describe('which fixes only open something (the row is not marked as changing)', () => {
  it.each(Object.values(cases).map((c) => c.fix.action))('%s', (action) => {
    const opens = ['open_in_merger', 'open_workshop_page', 'subscribe_workshop', 'keep_version'].includes(action);
    expect(opensOnly(cases[action].fix)).toBe(opens);
  });
});

describe('which buttons a finding offers', () => {
  const profile = { kind: 'profile' } as const;
  const server = { kind: 'server', name: 'S' } as const;
  const actions = (fixes: HealthFix[]) => fixes.map((f) => f.action);

  it('every fix that acts on disk or opens a page is offered on the profile', () => {
    const fixes = Object.values(cases).map((c) => c.fix).filter((f) => ACTION_FIXES.has(f.action));
    expect(actions(offeredFixes(issue('x', fixes), list, profile).fixes)).toEqual(actions(fixes));
  });

  it('a list fix is offered only when it would change the list', () => {
    const fixes: HealthFix[] = [{ action: 'enable_mod', mod_id: 'A' }, { action: 'enable_mod', mod_id: 'Off' }, { action: 'move_before', mod_id: 'A', before: 'B' }, { action: 'remove_from_list', entry: 'Gone' }];
    expect(offeredFixes(issue('x', fixes), list, profile).fixes).toEqual([fixes[1]]);
  });

  it('the mods that must stay on are never offered to switch off', () => {
    expect(offeredFixes(issue('x', [{ action: 'disable_mod', mod_id: STUDIO_LINK_MOD_ID }]), list, profile).fixes).toEqual([]);
  });

  it('on a server, only fixes to files outside the patch package are offered', () => {
    const fixes = Object.values(cases).map((c) => c.fix);
    expect(actions(offeredFixes(issue('x', fixes), list, server).fixes)).toEqual([
      'subscribe_workshop', 'open_workshop_page', 'make_compatible_copy', 'keep_version', 'remove_compatible_copy', 'open_in_merger', 'dismiss_known_issue', 'adopt_workshop_copy', 'recopy_workshop',
    ]);
  });

  it('switch on then move is one button', () => {
    const fixes: HealthFix[] = [{ action: 'enable_mod', mod_id: 'Off' }, { action: 'move_before', mod_id: 'B', before: 'A' }];
    const offered = offeredFixes(issue('x', fixes), list, profile);
    expect(offered.enableThenMove).toBe(true);
    expect(offered.applicable).toEqual(fixes);
    expect(offered.fixes).toEqual([fixes[0]]);
  });

  it('a Java mod ZombieBuddy left out goes off with its users in one button', () => {
    const fixes: HealthFix[] = [{ action: 'disable_mod', mod_id: 'Lib' }, { action: 'disable_mod', mod_id: 'Uses' }];
    expect(offeredFixes(issue('zb_excluded', fixes), list, profile).fixes).toEqual([fixes[0]]);
    expect(offeredFixes(issue('other', fixes), list, profile).fixes).toEqual(fixes);
  });
});
