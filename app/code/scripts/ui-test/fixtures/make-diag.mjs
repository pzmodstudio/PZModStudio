import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const demo = JSON.parse(readFileSync(join(here, 'demo.json'), 'utf8'));
const Z = 'C:/Users/Demo/Zomboid';
const paths = demo.calls.get_auto_paths[0].result;
const deps = ['ViewpointHouses', 'ViewpointShops', 'ViewpointFarms', 'ViewpointRoads', 'ViewpointLights', 'ViewpointSigns', 'ViewpointBridges', 'ViewpointParks'];
const extra = [
  ['Viewpoint', 'Viewpoint', '3200000000', []],
  ['BetterLockpicking', 'Better Lockpicking', '3200000100', ['ModOptions']],
  ['Hydrocraft', 'Hydrocraft', '3200000200', []],
  ['RavenCreek', 'Raven Creek', '3200000300', []],
  ['BedfordFalls', 'Bedford Falls', '3200000400', []],
  ...deps.map((id, i) => [id, id.replace('Viewpoint', 'Viewpoint '), String(3200001000 + i), ['Viewpoint']]),
];
const base = demo.calls.scan_all_installed_mods_cmd[0].result.map((m) => (m.id === 'ModOptions' ? { ...m, enabled: false } : m));
const raw = [...base, ...extra.map(([id, name, ws, req], i) => ({ id, name, workshop_id: ws, author: 'Demo author', version: '1.0', require: req, enabled: true, is_map_mod: false, loadable_on_installed_build: id !== 'Viewpoint', installed_at: 1765000000 + i }))];
const active = raw.filter((m) => m.enabled).map((m) => m.id);
const cls = (state, certainty = 'rule', scope = 'combo') => ({ state, scope, certainty, auto_fix: false });
const issue = (severity, code, mod_id, message, fixes, state, params = {}, more = {}) => ({ severity, code, mod_id, message, fixes, related: [], params, class: cls(state, more.certainty), ...more });
const issues = [
  issue('warning', 'dependency_not_enabled', 'BetterLockpicking', 'Better Lockpicking (BetterLockpicking) requires Mod Options (ModOptions), which is installed but off in this list.', [{ action: 'enable_mod', mod_id: 'ModOptions' }], 'act', { mod: 'Better Lockpicking (BetterLockpicking)', dep: 'Mod Options (ModOptions)' }),
  issue('warning', 'duplicate_entry', 'Hydrocraft', 'Hydrocraft is in the active list more than once', [{ action: 'remove_from_list', entry: 'Hydrocraft' }], 'act', { mod: 'Hydrocraft' }),
  issue('error', 'outside_version_range', 'Viewpoint', 'Viewpoint (Viewpoint) supports game versions 42.22 to 42.22; you have 42.23. The game will not load it.', [{ action: 'make_compatible_copy', mod_id: 'Viewpoint' }, { action: 'disable_mod', mod_id: 'Viewpoint' }], 'act', { variant: '', mod: 'Viewpoint (Viewpoint)', build: '42.23', min: '42.22', max: '42.22', minKey: '', maxKey: '' }, { class: { state: 'act', scope: 'mod', certainty: 'rule', auto_fix: false } }),
  ...deps.map((id) => ({ ...issue('error', 'dependency_unavailable', id, `${id} requires Viewpoint, which is unavailable: Viewpoint (Viewpoint) cannot load on this build`, [], 'act', { variant: 'cannot_load', mod: `${id} (${id})`, dep: 'Viewpoint', culprit: 'Viewpoint (Viewpoint)' }), related: ['Viewpoint'] })),
  issue('warning', 'load_after_order', 'RavenCreek', 'Raven Creek asks to load after BedfordFalls, but BedfordFalls comes later in the list', [{ action: 'move_before', mod_id: 'BedfordFalls', before: 'RavenCreek' }], 'recommended', { mod: 'Raven Creek (RavenCreek)', other: 'BedfordFalls' }),
  issue('info', 'updated_since_last_play', null, '2 active mods were updated since you last played: True Actions, Better Sorting. If a save misbehaves, start with these.', [], 'info', { n: '2', mods: 'True Actions, Better Sorting', more: '', andMoreKey: '' }),
  issue('info', 'compatible_copy', 'RVInteriors', 'RV Interiors runs from a fixed copy the Studio made.', [{ action: 'remove_compatible_copy', folder: 'RVInteriors_compat' }], 'handled', { mod: 'RV Interiors (RVInteriors)', changes: 'Rewrote 4 require path(s) Build 42 moved, in 2 file(s): a.lua.' }),
];
const health = { catalog: { ...demo.calls.get_mod_health_cmd[0].result.catalog, game_version: '42.23.0' }, report: { game_version: '42.23.0', active_count: active.length, errors: 10, warnings: 3, issues } };
const instance = { ...demo.calls.list_instances[0].result[0], active_mod_ids: active, load_order: active, members: raw.map((m) => m.id), last_played_build: '42.22' };
const frozen = { dir: 'D:/Games/PZ-42.22.2', version: '42.22.2', build_id: '1', branch: 'public', frozen_at: 1765000000, total_bytes: 1, linked_bytes: 1, behind_build: null, behind_version: null };
const builds = { game_dir: 'C:/Games/ProjectZomboid', installed_version: '42.23.0', steam: null, branches: [], branches_source: '', stable_version: '42.23.0', pre_release_version: null, pre_release_active: false, frozen: [frozen], steamcmd_builds: [], choices: [], prerelease_dir: '', prerelease_default: '', prerelease_ready: false, freeze_root: '' };
const call = (args, result) => ({ args, result });
const now = Math.floor(Date.now() / 1000);
const fixCheck = (mod, code, action, key, extra, more) => ({ id: `fix|${code}|${mod}|`, target: { kind: 'fix', code, mod_id: mod, key: null, extra: { action, issue_key: key, state: 'act', ...extra } }, at: now - 3600, recheck: 'fixed', checked_at: now - 3500, ask: false, answer: '', answered_at: 0, played: 0, brain: '', ...more });
const checks = [
  fixCheck('NightSprint', 'learned_issue', 'disable_mod', 'learned_issue|NightSprint|x', { undo: 'enable_mod', undo_mod: 'NightSprint' }, { ask: true, played: 1, at: now - 86400 * 2 }),
  fixCheck('OldMap', 'missing_mod', 'remove_from_list', 'missing_mod|OldMap|x', {}, {}),
];
const lesson = (id, kind, mod, since, verdict, action, more = {}) => ({ id, kind, mod_id: mod, since, until: null, code: 'lua_error', title: 'Lua error', key: null, params: {}, action, verdict, sessions: 6, bad: 4, confidence: 'likely', fixed_by: null, player: null, text: '', ...more });
const journal = (id, at, mod, was, nowV) => ({ id, at, lesson: id, mod_id: mod, was, now: nowV, was_confidence: 'guess', now_confidence: 'likely', sessions_was: 2, sessions_now: 5 });
const diary = {
  lessons: [lesson('l1', 'fix', 'NightSprint', now - 86400 * 2, 'worked', 'disable_mod'), lesson('l2', 'error', 'TrueActions', now - 86400 * 6, 'fails', '')],
  journal: [journal('j1', now - 86400, 'NightSprint', 'waiting', 'worked'), journal('j2', now - 86400 * 4, 'TrueActions', '', 'fails'), journal('j3', now - 86400 * 9, 'BetterSorting', 'fails', 'stopped')],
  edits: {},
};
const rec = {
  ...demo,
  name: 'diag',
  calls: {
    ...demo.calls,
    list_instances: [call({ userZomboidDir: Z }, [instance])],
    scan_all_installed_mods_cmd: [call({ paths }, raw)],
    get_mod_health_cmd: [call({}, health)],
    game_builds_view_cmd: [call({}, builds)],
    doctor_checks_cmd: [call({}, checks)],
    learned_summary_cmd: [call({}, { build: '42.23', sessions_on_build: 14, issues: [] })],
    doctor_diary_cmd: [call({}, diary)],
  },
};
const dir = process.argv[2] ?? here;
writeFileSync(join(dir, 'diag.json'), JSON.stringify(rec, null, 1));

const facts = { events: [], installed_version: '42.23.0', steam_branch: 'public', pre_release_active: false, pre_release_version: null, frozen: [{ version: '42.22.2', branch: 'public' }], keep_missing: 0, data_ready: false, marks: {} };
const step = (id, state, more = {}) => ({ id, state, reason: null, ...more });
const cycleView = (cycles, more = {}) => ({ cycles, facts, readiness: null, doctor: null, after: null, game_running: false, ...more });
const preRelease = { key: 'pre:42.24', kind: 'pre_release', version: '42.24.0', at: now - 86400, phase: 'prepare', current: 'ready', done: false, try_it: 'offered', steps: [step('freeze', 'done'), step('ready', 'current'), step('keep', 'todo'), step('switch', 'todo', { optional: true }), step('data', 'todo', { optional: true }), step('play', 'todo', { optional: true })] };
const update = { key: 'update:42.23', kind: 'game_update', version: '42.23.0', at: now - 7200, phase: 'after', current: 'doctor', done: false, steps: [step('update', 'done'), step('doctor', 'current'), step('summary', 'waiting'), step('clean', 'todo')] };
const readiness = { target: '42.24', checked_at: now - 3600, total: 40, now: 36, before: null, before_at: null, newly: [], lost: [], ships: [] };
const variant = (name, extra) => writeFileSync(join(dir, `${name}.json`), JSON.stringify({ ...rec, name, calls: { ...rec.calls, ...extra } }, null, 1));
const calm = issues.filter((i) => i.class.state !== 'act');
const stepCheck = { id: 'step|blamed:TrueActions|TrueActions||1', target: { kind: 'step', code: 'blamed:TrueActions', mod_id: 'TrueActions', key: null, extra: { symptom: 'crash', tried: 'health,blamed:TrueActions', fix_at: String(now - 7200) } }, at: now - 7200, recheck: '', checked_at: 0, ask: true, answer: '', answered_at: 0, played: 1, brain: '' };
variant('diag-hunt', {
  get_mod_health_cmd: [call({}, { ...health, report: { ...health.report, errors: 0, warnings: 1, issues: calm } })],
  doctor_checks_cmd: [call({}, [{ ...checks[0], answer: 'no', answered_at: now - 600 }, stepCheck])],
  bisect_estimate_cmd: [call({}, { candidates: 18, launches: 5 })],
});
variant('diag-pre', { update_cycle_view_cmd: [call({}, cycleView([preRelease], { readiness, facts: { ...facts, pre_release_version: '42.24.0' } }))] });
const keyOf = (i) => `${i.code}|${i.mod_id ?? ''}|${i.message}`;
const stillFix = (i, mod, action, extra) => ({ ...fixCheck(mod, i.code, action, keyOf(i), extra, {}), id: `fix|${i.code}|${mod}||still`, recheck: 'still', checked_at: now - 60 });
const savesNow = { saves: [{ id: 'Sandbox/Riverside', mode: 'Sandbox', world: 'Riverside', bytes: 1, files: 1, modified: now - 1800, mods: active.filter((id) => id !== 'ModOptions'), server_mods: null, server_mod_ids: [] }], backup_dir: '', backups_bytes: 0, free_bytes: null, total_bytes: null, keep_automatic: 3, removed: [], lost: [] };
const learned = (mod, name) => issue('error', 'learned_issue', mod, `${name} gave the same error in 5 of 7 of your sessions`, [{ action: 'disable_mod', mod_id: mod }], 'act', { mod: `${name} (${mod})`, seen: '5', on: '7', last: '17/12', what: 'attempted index of non-table', evidence: '' }, { certainty: 'seen', class: cls('act', 'seen', 'mod') });
const seenIssues = [learned('NightSprint', 'NightSprint'), learned('TrueActions', 'True Actions')];
variant('diag-still', {
  get_mod_health_cmd: [call({}, { ...health, report: { ...health.report, issues: [...seenIssues, ...issues] } })],
  doctor_checks_cmd: [call({}, [stillFix(seenIssues[0], 'NightSprint', 'disable_mod', { game_open: '1' }), stillFix(seenIssues[1], 'TrueActions', 'disable_mod', {}), stillFix(issues[1], 'Hydrocraft', 'remove_from_list', { game_open: '1' })])],
  saves_overview_cmd: [call({}, { ...savesNow, saves: [{ ...savesNow.saves[0], mods: active }] })],
});
variant('diag-update', { update_cycle_view_cmd: [call({}, cycleView([update]))] });
const game = { role: 'player', pid: 4242, name: '1', zomboid_dir: Z, log_path: `${Z}/console.txt`, ram_mb: 6200, ram_max_mb: 8192, cpu_percent: 18, state: 'in_game', errors: 0, connect: null, step: null, uptime_s: 900, screen: null };
const running = { mp_test_status_cmd: [call({}, { pc_total_mb: 32768, pc_free_mb: 14000, processes: [game], second_dir: '', second_dir_ready: false, phase: null, game_heap_mb: null })] };
variant('diag-running', running);
variant('diag-monitor', { ...running, get_dedicated_server_status: [call({}, { is_running: false, server_name: null, nosteam: false, pid: null })] });
