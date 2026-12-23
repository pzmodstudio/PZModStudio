import { writeFileSync } from 'node:fs';
const Z = 'C:/Users/Demo/Zomboid';
const paths = { pz_install_dir: 'C:/Games/ProjectZomboid', workshop_dir: 'C:/Games/steamapps/workshop/content/108600', user_zomboid_dir: Z, mod_list_ini_path: `${Z}/mods/default.txt`, is_valid: true };
const mods = [
  ['Z_StudioLink', 'PZ Mod Studio - Link', null, 'PZ Mod Studio', []],
  ['ModOptions', 'Mod Options', '2169435993', 'Star', []],
  ['BetterSorting', 'Better Sorting', '2313387159', 'Blindcoder', []],
  ['TrueActions', 'True Actions', '2487022075', 'iBrRus', ['ModOptions']],
  ['ExpandedHelicopters', 'Expanded Helicopter Events', '2458631365', 'Chuckleberry Finn', ['ModManager']],
  ['RVInteriors', 'RV Interiors', '2822286426', 'Maxwell', []],
  ['MapDemoTown', 'Demo Town Map', '2900000001', 'Demo Mapper', []],
];
const raw = mods.map(([id, name, ws, author, req], i) => ({ id, name, workshop_id: ws, author, version: '1.' + i, require: req, enabled: i < 6, is_map_mod: id.startsWith('Map'), loadable_on_installed_build: true, installed_at: 1765000000 + i * 86400 }));
const active = raw.filter((m) => m.enabled).map((m) => m.id);
const instance = { id: 'demo', name: 'Demo profile', created_at: '2026-11-01T10:00:00Z', is_active: true, active_mod_ids: active, load_order: active, members: raw.map((m) => m.id), last_played_build: '42.13', target_build: '42' };
const catalog = { game_version: '42.13.1', mods: raw.map((m) => ({ id: m.id, name: m.name, source: m.workshop_id ? { kind: 'workshop', workshop_id: m.workshop_id } : { kind: 'local' }, origin: null, workshop_state: null, root_dir: `${Z}/mods/${m.id}`, shadowed_by: null, loadability: { status: 'loadable' } })) };
const issues = [
  { severity: 'error', code: 'missing_dependency', mod_id: 'ExpandedHelicopters', message: 'Requires ModManager, which is not installed.', fixes: [], related: ['ModManager'], params: { dependency: 'ModManager' }, class: { state: 'act', scope: 'mod', certainty: 'rule', auto_fix: false } },
  { severity: 'warning', code: 'load_order', mod_id: 'TrueActions', message: 'Loads before ModOptions, which it needs.', fixes: [], related: ['ModOptions'], class: { state: 'recommended', scope: 'mod', certainty: 'rule', auto_fix: true } },
];
const health = { catalog, report: { game_version: '42.13.1', active_count: active.length, errors: 1, warnings: 1, issues } };
const call = (args, result) => ({ args, result });
const colors = ['#7f1d1d', '#14532d', '#1e3a8a', '#713f12', '#4c1d95', '#134e4a', '#831843', '#3f3f46'];
const titles = ['Better Car Physics', 'Fishing Overhaul', 'Bandits Week', 'Military Vehicles Pack', 'Cooking Expanded', 'Bicycles', 'Night Sprinters Lite', 'Furniture Moving+'];
const thumb = (c, t) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="${c}"/><text x="16" y="100" font-family="sans-serif" font-size="22" fill="#fff">${t}</text></svg>`);
const items = titles.map((t, i) => ({ workshop_id: String(3100000000 + i), found: true, title: t, summary: `A demo Workshop item: ${t}.`, preview_url: thumb(colors[i], t), time_updated: 1765000000 - i * 90000, time_created: 1740000000, subscriptions: 250000 - i * 21000, favorited: 9000 - i * 700, file_size: (i + 1) * 4200000, tags: ['Build 42', i % 2 ? 'Vehicles' : 'QoL'], builds: ['42'], is_project_zomboid: true, banned: false, page_url: `https://steamcommunity.com/sharedfiles/filedetails/?id=${3100000000 + i}`, children: [], is_collection: false, creator: 'Demo author' }));
const logLines = [
  ['LOG  : General     , 1765300000000> Loading mods...', false],
  ['LOG  : Mod         , 1765300000100> loading ModOptions', false],
  ['LOG  : Mod         , 1765300000200> loading TrueActions', false],
  ['WARN : Lua         , 1765300000300> TrueActions: sitting animation missing', false],
  ['ERROR: General     , 1765300000400> ExceptionLogger.logException> Exception thrown java.lang.RuntimeException: attempted index: getSquare of non-table: null', true],
  ['LOG  : General     , 1765300000500> game loading took 41 seconds', false],
];
const rec = {
  version: 1, name: 'demo', createdAt: '2026-12-10T00:00:00.000Z',
  calls: {
    get_auto_paths: [call({}, paths)],
    list_instances: [call({ userZomboidDir: Z }, [instance])],
    scan_all_installed_mods_cmd: [call({ paths }, raw)],
    take_forgotten_mods_cmd: [call({}, { unsubscribed: [], gone: [] })],
    get_mod_health_cmd: [call({}, health)],
    mod_load_times_cmd: [call({ paths }, { log_file: null, session: null, mods: [] })],
    profiler_status_cmd: [call({ paths }, { on: false, saves: [], report: null })],
    studio_home_adopt_cmd: [call({ paths }, { adopted: [], ambiguous: [] })],
    mod_meta_cmd: [call({ paths }, { notes: { BetterSorting: 'Sorts the inventory.' }, groups: [{ name: 'Quality of life', color: '#14532d', mods: ['BetterSorting', 'ModOptions'] }] })],
    studio_home_status_cmd: [call({ paths }, { mode: 'home', home: 'D:/PZModStudio', source: 'app_data', home_exists: true, declined: false, fresh_start: false, waiting_for_choice: false, legacy_data: false, moving_to: null, journal: null, restart_needed: false, game_running: false, server_running: false })],
    studio_home_places_cmd: [call({ paths }, [
      { kind: 'settings', path: 'D:/PZModStudio/settings', drive: 'D:', bytes: 48000, files: 6, exists: true, zomboid: null, in_home: true },
      { kind: 'zomboid', path: 'D:/PZModStudio/zomboid', drive: 'D:', bytes: 6400000, files: 210, exists: true, zomboid: Z, in_home: true },
      { kind: 'media', path: 'D:/PZModStudio/media', drive: 'D:', bytes: 52000000, files: 38, exists: true, zomboid: null, in_home: true },
    ])],
    zomboid_bridge_status_cmd: [call({ paths }, { zomboid: Z, real: 'D:/Zomboid', is_link: true, target: 'D:/Zomboid', journal: null, game_running: false, studio_home: 'D:/PZModStudio', mods_links: [{ path: `${Z}/mods/MyOwnMod`, target: 'D:/Work/MyOwnMod' }] })],
    workshop_search_cmd: [call({}, { total: items.length, page: 1, pages: 1, items })],
  },
  events: { 'sandbox-log': logLines.map(([line, is_error]) => ({ line, is_error })) },
};
writeFileSync(process.argv[2], JSON.stringify(rec, null, 1));
