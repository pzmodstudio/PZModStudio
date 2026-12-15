#!/usr/bin/env node
/**
 * The community mod index: one registry per mod in app/release/community/index/<id>.json, built into
 * app/release/community/index.json, which PZ Mod Studio carries inside the app (include_str!, at build time).
 *
 *   node scripts/community-index.js check   -- every registry is well formed (what a pull request must pass)
 *   node scripts/community-index.js build   -- check, then write app/release/community/index.json
 *
 * A registry's file name is its id with "/" written as "__" (dSAG's id is "2858201402/dailystatisticsandgains").
 *
 * Reports: what one player's PZ Mod Studio saw of a mod, in
 * app/release/community/reports/<registry file name without .json>/<GitHub name>.json, shaped like a registry.
 * Each player writes only their own file, so two players' pull requests never touch the same one.
 * The build folds every report into its mod's entry: lists joined, each issue once, with
 * `seen_by` (how many players saw it).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..', 'release', 'community');
const DIR = path.join(ROOT, 'index');
const OUT = path.join(ROOT, 'index.json');
const REPORTS = path.join(ROOT, 'reports');
const REPORTER_FILE = /^[A-Za-z0-9_-]{1,64}\.json$/;

const STATUSES = new Set(['verified', 'reported']);
const FIX_KINDS = new Set(['shim_patch', 'require_path', 'compatible_copy', 'disable_mod', 'replace_mod', 'none']);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const BUILD = /^\d{2}(\.\d+)?$/;

/** The shim's per-mod patch names, read from the shim that ships, so a fix cannot name a patch that is not there. */
function shimPatchNames() {
  const lua = fs.readFileSync(path.join(__dirname, '..', '..', 'mods', 'Z_PZModStudio_Bridge', 'media', 'lua', 'shared', 'Z_PZModStudio_Polyfills.lua'), 'utf8');
  const names = new Set();
  let inside = false;
  for (const raw of lua.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('Poly.patchDefaults = {')) { inside = true; continue; }
    if (!inside) continue;
    if (line.startsWith('}')) break;
    const m = /^(\w+)\s*=/.exec(line);
    if (m) names.add(m[1]);
  }
  return names;
}

/**
 * A mod's knowledge sheet (`ficha`, src-tauri/src/rules/ficha.rs): every fact says where it comes
 * from, players' words are signals with their thread and count, an imported fact names its source
 * and licence, and nothing personal (a path, a home folder) is in it.
 */
export const PROV_BY = new Set(['measured', 'seen_in_sessions', 'studio_verified', 'author', 'workshop', 'imported', 'reported_by_users']);
const PERSONAL = /(^|[^A-Za-z0-9])[A-Za-z]:[\\/]|[\\/](users|home)[\\/]|appdata/i;

export function fichaProblems(ficha) {
  const p = [];
  if (!ficha || typeof ficha !== 'object' || Array.isArray(ficha)) return ['ficha must be an object'];
  const provProblem = (prov, where) => {
    if (!prov || !PROV_BY.has(prov.by)) return `${where}: prov.by must be one of ${[...PROV_BY].join(', ')}`;
    if (prov.by === 'imported' && !(prov.source && prov.licence)) return `${where}: an imported fact names its source and licence`;
    if (prov.by === 'reported_by_users' && !(prov.source && /^https:\/\//.test(prov.source))) return `${where}: what players said links to the thread (source)`;
    if (prov.by === 'seen_in_sessions' && !Number.isInteger(prov.count)) return `${where}: say in how many sessions (count)`;
    if (prov.date !== undefined && !DATE.test(prov.date)) return `${where}: prov.date must be YYYY-MM-DD`;
    return null;
  };
  // Every fact ({ value, prov }) and every list entry carries its provenance.
  const facts = ['name', 'authors', 'workshop_ids', 'same_item', 'kind', 'adds', 'declared', 'java', 'map', 'api', 'security', 'workshop', 'required_by'];
  for (const key of facts) {
    if (ficha[key] === undefined) continue;
    if (!ficha[key] || !('value' in ficha[key])) p.push(`ficha.${key}: a fact is { value, prov }`);
    const e = provProblem(ficha[key]?.prov, `ficha.${key}`);
    if (e) p.push(e);
  }
  for (const key of ['aliases', 'builds', 'conflicts', 'mp', 'issues', 'signals']) {
    const list = ficha[key];
    if (list === undefined) continue;
    if (!Array.isArray(list)) {
      p.push(`ficha.${key} must be a list`);
      continue;
    }
    list.forEach((entry, i) => {
      const e = provProblem(entry?.prov, `${key}[${i}]`);
      if (e) p.push(`ficha.${e}`);
      if (key === 'signals' && entry?.prov?.by !== 'reported_by_users') p.push(`ficha.signals[${i}]: a signal is what players said (reported_by_users)`);
      if (key === 'signals' && !Number.isInteger(entry?.reporters)) p.push(`ficha.signals[${i}]: reporters is how many different players`);
      if (key === 'issues' && !(entry?.title ?? '').trim()) p.push(`ficha.issues[${i}]: title is missing`);
    });
  }
  if (ficha.successor !== undefined) {
    const e = provProblem(ficha.successor?.prov, 'successor');
    if (e) p.push(`ficha.${e}`);
  }
  const personal = (function find(v) {
    if (typeof v === 'string') return PERSONAL.test(v) ? v : null;
    if (Array.isArray(v)) return v.map(find).find(Boolean) ?? null;
    if (v && typeof v === 'object') return Object.entries(v).map(([k, x]) => (PERSONAL.test(k) ? k : find(x))).find(Boolean) ?? null;
    return null;
  })(ficha);
  if (personal) p.push(`ficha: something personal in it ("${personal.slice(0, 40)}"): no paths or home folders`);
  return p;
}

function problemsOf(registry, fileName, patches, reportDir) {
  const p = [];
  const str = (v) => typeof v === 'string' && v.trim().length > 0;
  const seen = (what, e) => {
    if (e.build !== undefined && !(str(e.build) && BUILD.test(e.build))) p.push(`${what}: build must look like "42" or "42.21"`);
    if (e.date !== undefined && !(str(e.date) && DATE.test(e.date))) p.push(`${what}: date must be YYYY-MM-DD`);
    if (e.status !== undefined && !STATUSES.has(e.status)) p.push(`${what}: status must be "verified" or "reported"`);
    if (!str(e.source) && !str(e.build)) p.push(`${what}: say where it was seen (source) or on which build`);
  };
  if (!str(registry.id)) p.push('id is missing');
  else if (reportDir !== undefined) {
    const dir = registry.id.replace(/\//g, '__');
    if (reportDir !== dir) p.push(`a report on ${registry.id} goes in reports/${dir}/`);
    if (!REPORTER_FILE.test(fileName)) p.push('a report is named after its reporter: letters, digits, - and _ (their GitHub name)');
  } else if (fileName !== registry.id.replace(/\//g, '__') + '.json') p.push(`file name must be ${registry.id.replace(/\//g, '__')}.json`);
  if (registry.name !== undefined && !str(registry.name)) p.push('name must be text');
  if (registry.workshop_id !== undefined && !/^\d+$/.test(registry.workshop_id)) p.push('workshop_id must be the number in the Workshop URL');
  for (const key of ['authors', 'builds', 'requires']) {
    if (registry[key] !== undefined && !(Array.isArray(registry[key]) && registry[key].every(str))) p.push(`${key} must be a list of text`);
  }
  if (registry.builds) for (const b of registry.builds) if (!/^\d{2}$/.test(b)) p.push(`builds: "${b}" is not a major build ("41", "42")`);
  for (const key of ['incompatible', 'load_after']) {
    const list = registry[key] ?? [];
    if (!Array.isArray(list)) { p.push(`${key} must be a list`); continue; }
    list.forEach((rel, i) => {
      const what = `${key}[${i}]`;
      if (!str(rel.id)) p.push(`${what}: id is missing`);
      else if (rel.id === registry.id) p.push(`${what}: a mod cannot relate to itself`);
      seen(what, rel);
    });
  }
  if (registry.successor !== undefined) {
    if (!str(registry.successor.id)) p.push('successor: id is missing');
    if (registry.successor.workshop_id !== undefined && !/^\d+$/.test(registry.successor.workshop_id)) p.push('successor: workshop_id must be a number');
  }
  if (registry.unneeded !== undefined) {
    // No longer needed from a build: the game does it, or the mod named in `by`.
    if (!/^\d+\.\d+/.test(registry.unneeded.since ?? '')) p.push('unneeded: since must be a build like 42.22');
    if (registry.unneeded.by !== undefined && !str(registry.unneeded.by)) p.push('unneeded: by is a mod id');
  }
  if (registry.workshop_ids !== undefined && !(Array.isArray(registry.workshop_ids) && registry.workshop_ids.every((w) => /^\d+$/.test(w)))) p.push('workshop_ids must be a list of Workshop numbers');
  if (registry.ficha !== undefined) p.push(...fichaProblems(registry.ficha));
  const issues = registry.issues ?? [];
  if (!Array.isArray(issues)) p.push('issues must be a list');
  else issues.forEach((issue, i) => {
    const what = `issues[${i}]`;
    if (!str(issue.title)) p.push(`${what}: title is missing`);
    if (issue.line !== undefined && !Number.isInteger(issue.line)) p.push(`${what}: line must be a number`);
    if (issue.mod_versions !== undefined && !(Array.isArray(issue.mod_versions) && issue.mod_versions.length > 0 && issue.mod_versions.every(str))) p.push(`${what}: mod_versions is a list of the mod's modversion= values it is about`);
    if (issue.builds !== undefined && !(Array.isArray(issue.builds) && issue.builds.length > 0 && issue.builds.every((b) => BUILD.test(b)))) p.push(`${what}: builds is a list of game builds like 42.22`);
    if (issue.with !== undefined && !(Array.isArray(issue.with) && issue.with.every((w) => w && str(w.id)
      && (w.versions === undefined || (Array.isArray(w.versions) && w.versions.every(str)))
      && (w.order === undefined || w.order === 'after' || w.order === 'before')))) p.push(`${what}: with is a list of { id, versions?, order?: "after" | "before" }`);
    if (issue.file !== undefined && (!str(issue.file) || issue.file.startsWith('/') || issue.file.includes('..'))) p.push(`${what}: file is a path from the mod's root (media/lua/...)`);
    const fix = issue.fix ?? { kind: 'none' };
    if (!FIX_KINDS.has(fix.kind)) p.push(`${what}: fix.kind must be one of ${[...FIX_KINDS].join(', ')}`);
    if (fix.kind === 'shim_patch' && !patches.has(fix.name)) p.push(`${what}: the shim has no patch named "${fix.name}" (${[...patches].join(', ')})`);
    if (fix.kind === 'require_path' && !(str(fix.from) && str(fix.to))) p.push(`${what}: a require_path fix needs from and to`);
    if (fix.kind === 'replace_mod' && !str(fix.with)) p.push(`${what}: a replace_mod fix needs with (the mod id to use instead)`);
    if ((fix.kind === 'require_path' || fix.kind === 'compatible_copy') && !str(issue.file)) p.push(`${what}: say which file, so the Studio knows when it is already fixed`);
    seen(what, issue);
  });
  return p;
}

function readAll() {
  const patches = shimPatchNames();
  const mods = {};
  const errors = [];
  for (const fileName of fs.readdirSync(DIR).sort()) {
    if (!fileName.endsWith('.json')) continue;
    let registry;
    try {
      registry = JSON.parse(fs.readFileSync(path.join(DIR, fileName), 'utf8'));
    } catch (e) {
      errors.push(`${fileName}: not JSON (${e.message})`);
      continue;
    }
    for (const problem of problemsOf(registry, fileName, patches)) errors.push(`${fileName}: ${problem}`);
    if (mods[registry.id]) errors.push(`${fileName}: ${registry.id} is already filed`);
    mods[registry.id] = registry;
  }
  return { mods, errors };
}

/** One issue without its count or date, told apart as the app does (src/utils/errorShape.ts, factKey). */
const errorShape = (line) => line.replace(/^(ERROR|WARN)\s*:\s*\w+\s*f:\d+\s*(at [\w.]+\s*)?>?\s*/, '').replace(/\d+/g, 'N').trim().slice(0, 90);
const issueKey = (i) => `${(i.fix ?? { kind: 'none' }).kind}|${i.log ? errorShape(i.log) : String(i.title).replace(/\d+/g, 'N')}`;

function readReports(patches) {
  const reports = [];
  const errors = [];
  if (!fs.existsSync(REPORTS)) return { reports, errors };
  for (const dir of fs.readdirSync(REPORTS).sort()) {
    const full = path.join(REPORTS, dir);
    if (!fs.statSync(full).isDirectory()) continue;
    for (const fileName of fs.readdirSync(full).sort()) {
      if (!fileName.endsWith('.json')) continue;
      const where = `reports/${dir}/${fileName}`;
      let report;
      try {
        report = JSON.parse(fs.readFileSync(path.join(full, fileName), 'utf8'));
      } catch (e) {
        errors.push(`${where}: not JSON (${e.message})`);
        continue;
      }
      for (const problem of problemsOf(report, fileName, patches, dir)) errors.push(`${where}: ${problem}`);
      reports.push({ reporter: fileName.slice(0, -5).toLowerCase(), report });
    }
  }
  return { reports, errors };
}

/** Every report into its mod's entry, which a report makes when the mod has no registry yet. */
function foldReports(mods, reports) {
  const union = (a = [], b = []) => [...new Set([...a, ...b])];
  const byId = (a = [], b = []) => [...a, ...b.filter((r) => !a.some((x) => x.id === r.id))];
  const groups = new Map();
  for (const { reporter, report } of reports) {
    const m = (mods[report.id] ??= { id: report.id, authors: [], builds: [], requires: [], incompatible: [], load_after: [], issues: [] });
    for (const key of ['name', 'workshop_id']) if (!m[key] && report[key]) m[key] = report[key];
    for (const key of ['authors', 'builds', 'requires']) m[key] = union(m[key], report[key]);
    for (const key of ['incompatible', 'load_after']) m[key] = byId(m[key], report[key]);
    for (const issue of report.issues ?? []) {
      const key = report.id + '\n' + issueKey(issue);
      const g = groups.get(key) ?? { id: report.id, issues: [], reporters: new Set() };
      g.issues.push(issue);
      g.reporters.add(reporter);
      groups.set(key, g);
    }
  }
  for (const [key, g] of groups) {
    const m = mods[g.id];
    const latest = g.issues.reduce((a, b) => ((b.date ?? '') > (a.date ?? '') ? b : a));
    const builds = union([], g.issues.map((i) => i.build).filter(Boolean)).sort();
    const known = (m.issues ?? []).find((i) => m.id + '\n' + issueKey(i) === key);
    if (known) {
      // Written in the registry, and seen by these players too.
      known.seen_by = g.reporters.size + 1;
      continue;
    }
    m.issues = [...(m.issues ?? []), { ...latest, seen_by: g.reporters.size, ...(builds.length > 1 ? { builds_seen: builds } : {}) }];
  }
}

function main() {
  const mode = process.argv[2];
  if (mode !== 'check' && mode !== 'build') {
    console.error('usage: node scripts/community-index.js check|build');
    process.exit(2);
  }
  const { mods, errors } = readAll();
  const reported = readReports(shimPatchNames());
  errors.push(...reported.errors);
  if (errors.length) {
    for (const e of errors) console.error(`  ${e}`);
    console.error(`${errors.length} problem(s) in app/release/community/index and app/release/community/reports.`);
    process.exit(1);
  }
  const registries = Object.keys(mods).length;
  foldReports(mods, reported.reports);
  const ids = Object.keys(mods).sort();
  console.log(`${registries} registr${registries === 1 ? 'y' : 'ies'} and ${reported.reports.length} report(s) well formed; ${ids.length} mod(s) in the index.`);
  if (mode === 'build') {
    const dates = ids.flatMap((id) => [...(mods[id].issues ?? []), ...(mods[id].incompatible ?? []), ...(mods[id].load_after ?? [])].map((e) => e.date).filter(Boolean));
    const index = { version: 1, updated: dates.sort().pop() ?? null, mods: Object.fromEntries(ids.map((id) => [id, mods[id]])) };
    fs.writeFileSync(OUT, JSON.stringify(index, null, 2) + '\n');
    console.log(`Wrote ${path.relative(process.cwd(), OUT)}.`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
