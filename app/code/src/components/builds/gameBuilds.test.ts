import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import { BuildChoice, GameBuildsView, branchKind, branchOptions, choiceLabel, freezeOptions, needsBuildRoute, partToShow, pickChoice, preReleaseBranch, problemCode, problemText, readinessGroups, selectorShown, switchStage } from './gameBuilds';

const t = ((key: string, o?: Record<string, unknown>) => (o?.version !== undefined ? `${key}|${o.version}` : key)) as unknown as TFunction;

const choice = (over: Partial<BuildChoice>): BuildChoice => ({
  key: 'steam', kind: 'steam', version: '42.22.2', branch: 'public', build_id: '1', dir: 'G', data: 'normal', data_dir: 'Z', problem: null, ...over,
});
const view = (choices: BuildChoice[]): GameBuildsView => ({ choices } as unknown as GameBuildsView);

describe('game builds shaping', () => {
  it('labels each build by where it comes from and its branch', () => {
    expect(choiceLabel(choice({}), t)).toBe('builds.choice.steam.stable|42.22.2');
    expect(choiceLabel(choice({ kind: 'frozen', key: 'frozen:x' }), t)).toBe('builds.choice.frozen.stable|42.22.2');
    expect(choiceLabel(choice({ branch: 'pre-release', version: '42.23' }), t)).toBe('builds.choice.steam.pre|42.23');
    expect(choiceLabel(choice({ kind: 'steamcmd', branch: 'pre-release', version: '42.23' }), t)).toBe('builds.choice.steamcmd.pre|42.23');
    // Other Steam branches are not the pre-release: named by their branch, never "Pre-release".
    expect(choiceLabel(choice({ branch: 'legacy41', version: '41.78.16' }), t)).toBe('builds.choice.steam.other|41.78.16');
    expect(choiceLabel(choice({ kind: 'frozen', branch: '42.19', version: '42.19.2' }), t)).toBe('builds.choice.frozen.other|42.19.2');
    expect(choiceLabel(choice({ branch: 'beta', data: 'prerelease', version: '42.23' }), t)).toBe('builds.choice.steam.pre|42.23');
    expect(branchKind('legacy41')).toBe('other');
    expect(branchKind('public')).toBe('stable');
    expect(branchKind('unstable')).toBe('pre');
  });

  it('shows the selector only when there is a choice and routes all but plain stable', () => {
    expect(selectorShown(view([choice({})]))).toBe(false);
    expect(selectorShown(view([choice({ branch: 'pre-release', data: 'prerelease' })]))).toBe(true);
    const two = view([choice({}), choice({ key: 'frozen:x', kind: 'frozen' })]);
    expect(selectorShown(two)).toBe(true);
    expect(pickChoice(two, 'frozen:x')?.key).toBe('frozen:x');
    expect(pickChoice(two, 'gone')?.key).toBe('steam');
    expect(pickChoice(null, 'x')).toBeNull();
    expect(needsBuildRoute(choice({}))).toBe(false);
    expect(needsBuildRoute(choice({ data: 'prerelease', branch: 'pre-release' }))).toBe(true);
    expect(needsBuildRoute(choice({ kind: 'frozen' }))).toBe(true);
  });

  it('recommends the full copy when it fits and hardlinks when only they do', () => {
    const plan = { total_bytes: 10 * 1024 ** 3, copy_bytes: 50 * 1024 ** 2, same_volume: true, free_bytes: 100 * 1024 ** 3 } as never;
    expect(freezeOptions(plan).recommended).toBe('full');
    const tight = { ...(plan as object), free_bytes: 5 * 1024 ** 3 } as never;
    expect(freezeOptions(tight)).toMatchObject({ recommended: 'linked', fitsFull: false, fitsLinked: true });
    const otherDrive = { ...(plan as object), same_volume: false, free_bytes: 5 * 1024 ** 3 } as never;
    expect(freezeOptions(otherDrive)).toMatchObject({ recommended: null, linked: null });
  });

  it('follows Steam from the choice to the finished download', () => {
    const s = { chosen_branch: 'public', mounted_branch: 'public', ready: true, bytes_to_download: null, bytes_downloaded: null } as never;
    expect(switchStage(s, 'pre-release').stage).toBe('not_chosen');
    const dl = { chosen_branch: 'pre-release', mounted_branch: 'public', ready: false, bytes_to_download: 400, bytes_downloaded: 100 } as never;
    expect(switchStage(dl, 'pre-release')).toEqual({ stage: 'downloading', percent: 25 });
    const done = { chosen_branch: 'pre-release', mounted_branch: 'pre-release', ready: true } as never;
    expect(switchStage(done, 'pre-release').stage).toBe('done');
  });

  it('reads branch names from Steam and keeps a dropped one visible', () => {
    const b = (name: string, description = '') => ({ name, build_id: '1', time_updated: 1, description });
    expect(preReleaseBranch([b('public'), b('42.21', 'temporary fall-back'), b('pre-release', 'Pre-release testing')])).toBe('pre-release');
    expect(branchOptions([b('public'), b('pre-release')], 'unstable')).toEqual([
      { name: 'public', known: true },
      { name: 'pre-release', known: true },
      { name: 'unstable', known: false },
    ]);
    expect(branchOptions([], 'public')).toEqual([{ name: 'public', known: true }]);
  });

  it('says a missing or unchosen Zomboid folder in every language', async () => {
    for (const lang of ['en', 'es', 'de', 'fr', 'pt-BR', 'ru', 'zh-CN']) {
      const problem = (await import(`../../locales/${lang}.json`)).default.builds.problem as Record<string, string>;
      const said = ((key: string) => problem[key.replace('builds.problem.', '')] ?? key) as unknown as TFunction;
      for (const code of ['zomboid_missing', 'zomboid_not_chosen']) {
        const text = problemText(`${code}: The chosen Zomboid folder D:\\Gone is not there.`, said);
        expect(text, `${lang} ${code}`).toBe(problem[code]);
        expect(text.length, `${lang} ${code}`).toBeGreaterThan(10);
      }
    }
  });

  it('says problems by code', () => {
    expect(problemCode('data_missing: The pre-release needs...')).toBe('data_missing');
    expect(problemText('weird_code: Plain words.', t)).toBe('Plain words.');
    const r = { mods: [{ status: 'same' }, { status: 'blocked' }, { status: 'ships_folder' }] } as never;
    expect(readinessGroups(r).map((g) => g.status)).toEqual(['blocked', 'ships_folder', 'same']);
  });
});

describe('partToShow: the builds window scrolls to the part asked for once per opening', () => {
  it('waits for the builds to be read, then shows the part once', () => {
    expect(partToShow('freeze', false, 1, 0)).toBeNull();
    expect(partToShow('freeze', true, 1, 0)).toBe('freeze');
  });
  it('never again on the reads a copy in progress makes every 2 s', () => {
    // After the first jump the window remembers the opening it was shown for (1): each progress
    // read brings a new view, and none of them may move the player's scroll.
    for (let read = 0; read < 50; read++) expect(partToShow('freeze', true, 1, 1)).toBeNull();
  });
  it('a new opening shows the part again; no part asked, nothing moves', () => {
    expect(partToShow('freeze', true, 2, 1)).toBe('freeze');
    expect(partToShow('', true, 3, 2)).toBeNull();
    expect(partToShow(null, true, 3, 2)).toBeNull();
  });
});
