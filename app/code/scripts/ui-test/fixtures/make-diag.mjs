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
  issue('info', 'updated_since_last_play', 'TrueActions', 'True Actions was updated since you last played.', [], 'info', { mod: 'True Actions (TrueActions)' }),
  issue('info', 'updated_since_last_play', 'BetterSorting', 'Better Sorting was updated since you last played.', [], 'info', { mod: 'Better Sorting (BetterSorting)' }),
  issue('info', 'compatible_copy', 'RVInteriors', 'RV Interiors runs from a fixed copy the Studio made.', [{ action: 'remove_compatible_copy', folder: 'RVInteriors_compat' }], 'handled', { mod: 'RV Interiors (RVInteriors)' }),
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
  },
};
writeFileSync(process.argv[2] ?? join(here, 'diag.json'), JSON.stringify(rec, null, 1));
