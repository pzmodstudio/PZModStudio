#!/usr/bin/env node
/**
 * Mod fichas: the knowledge sheet of each mod (src-tauri/src/rules/ficha.rs), made from what the
 * Studio's own analysers measure in the installed mods, what each author declares, what the
 * Workshop says, what this PC saw in its sessions and, as signals only, what players say in each
 * item's public Workshop thread. Every fact carries where it comes from (`prov`).
 *
 *   node scripts/mod-fichas.js --mods A,B,C --out <folder> [options]
 *
 *   --mods A,B,C          the mod ids to write fichas for (or --all-active: every mod of the list)
 *   --out <folder>        where <mod_id>.json and README.md go (e.g. private/fichas-sample)
 *   --mcp <exe>           the Studio's MCP server (default: ./pz-mcp-server.exe)
 *   --zomboid <folder>    the Zomboid folder the analysers read: its mods/default.txt is the list
 *                         conflicts are measured against, PZModStudio_Learned.json the sessions.
 *                         The analysers keep their caches there, so a copy is the polite choice.
 *   --workshop <folder>   Steam's workshop/content/108600 (default: the Studio's)
 *   --prerelease 42.23    also say how each mod fares on the pre-release's folder rules
 *   --steam               read the Workshop (details, comments, discussions): one request at a
 *                         time, --spacing ms apart (default 3500), cached in --steam-cache
 *   --steam-cache <dir>   default: <os temp>/pz-fichas-steam
 *   --comment-pages N     pages of 50 comments per item (default 4)
 *
 * Read-only on the mods, the game and Steam's folders: files are only read. Nothing personal goes
 * into a ficha (no paths, profile names, notes or user names; commenters are counted, never named,
 * and their words are never kept beyond a few words of an error). A ficha that still holds a path
 * is refused before it is written.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const GENERATOR = 'mod-fichas 1';
const SEEN_SESSIONS_MIN = 5;
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60e3).toISOString().slice(0, 10);
const dateOf = (unix) => (unix ? new Date(unix * 1000).toISOString().slice(0, 10) : null);

// ------------------------------------------------------------------ arguments

export function parseArgs(argv) {
  const a = { mods: [], allActive: false, steam: false, spacing: 3500, commentPages: 4 };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const v = () => argv[++i];
    if (k === '--mods') a.mods = v().split(',').map((s) => s.trim()).filter(Boolean);
    else if (k === '--all-active') a.allActive = true;
    else if (k === '--out') a.out = v();
    else if (k === '--mcp') a.mcp = v();
    else if (k === '--zomboid') a.zomboid = v();
    else if (k === '--workshop') a.workshop = v();
    else if (k === '--prerelease') a.prerelease = v();
    else if (k === '--steam') a.steam = true;
    else if (k === '--steam-cache') a.steamCache = v();
    else if (k === '--spacing') a.spacing = Math.max(3000, Number(v()) || 3500);
    else if (k === '--comment-pages') a.commentPages = Math.max(1, Math.min(10, Number(v()) || 4));
    else throw new Error(`unknown argument ${k}`);
  }
  return a;
}

// ------------------------------------------------------------------ the Studio's MCP server

function mcpClient(exe) {
  const p = spawn(exe, [], { stdio: ['pipe', 'pipe', 'ignore'] });
  let buf = '';
  let id = 0;
  const wait = new Map();
  p.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      if (!line.trim()) continue;
      try {
        const m = JSON.parse(line);
        if (wait.has(m.id)) {
          wait.get(m.id)(m);
          wait.delete(m.id);
        }
      } catch {
        /* a log line */
      }
    }
  });
  const rpc = (method, params) =>
    new Promise((res) => {
      const n = ++id;
      wait.set(n, res);
      p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n');
    });
  return {
    init: () => rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'mod-fichas', version: '1' } }),
    async call(name, args) {
      const r = await rpc('tools/call', { name, arguments: args });
      const text = r.result?.content?.[0]?.text;
      if (r.result?.isError) return { error: text ?? 'error' };
      try {
        return JSON.parse(text);
      } catch {
        return { error: text ?? JSON.stringify(r.error ?? r) };
      }
    },
    close: () => p.kill(),
  };
}

// ------------------------------------------------------------------ mod.info and folders

/** mod.info as the game reads it: key=value lines; lists split on commas, B42's "\" prefix gone. */
export function parseModInfo(text) {
  const info = {};
  for (const raw of text.split(/\r?\n/)) {
    const m = /^\s*([A-Za-z0-9_]+)\s*=(.*)$/.exec(raw);
    if (!m) continue;
    const key = m[1];
    const value = m[2].trim();
    if (key === 'tiledef' || key === 'pack') (info[key] ??= []).push(value);
    else info[key] = value;
  }
  return info;
}
export const idList = (v) => (v ? v.split(/[,;]/).map((s) => s.trim().replace(/^\\+/, '')).filter(Boolean) : []);

const versionKey = (v) => (v.match(/\d+/g) ?? []).map(Number);
export function compareVersions(a, b) {
  const x = versionKey(a);
  const y = versionKey(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** The folders the game reads for a mod on a build: common/ and the highest version folder up to it, else the root. */
export function effectiveDirs(modRoot, build) {
  const subs = fs.existsSync(modRoot) ? fs.readdirSync(modRoot, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : [];
  const versions = subs.filter((s) => /^\d+(\.\d+)*$/.test(s) && s.startsWith('4')).sort(compareVersions);
  const fit = versions.filter((v) => compareVersions(v, build) <= 0).pop();
  const dirs = [];
  if (subs.includes('common')) dirs.push(path.join(modRoot, 'common'));
  if (fit) dirs.push(path.join(modRoot, fit));
  // The root is Build 41's: B42 reads it only when the mod has neither common/ nor a version folder.
  if (!dirs.length && fs.existsSync(path.join(modRoot, 'mod.info'))) dirs.push(modRoot);
  return { dirs, versionFolders: versions, folder: fit ?? null };
}

/** Every Workshop mod on disk: id -> { workshopId, root, folder name }. */
export function scanWorkshop(workshopDir, build) {
  const out = new Map();
  if (!workshopDir || !fs.existsSync(workshopDir)) return out;
  for (const item of fs.readdirSync(workshopDir)) {
    const mods = path.join(workshopDir, item, 'mods');
    if (!/^\d+$/.test(item) || !fs.existsSync(mods)) continue;
    for (const folder of fs.readdirSync(mods)) {
      const root = path.join(mods, folder);
      const { dirs, versionFolders, folder: vf } = effectiveDirs(root, build);
      const infoPath = [...dirs].reverse().map((d) => path.join(d, 'mod.info')).find((p) => fs.existsSync(p)) ?? [path.join(root, 'mod.info')].find((p) => fs.existsSync(p));
      // A Build 41-only folder beside one with a B42 folder of the same id: the B42 one is what the game reads.
      if (!infoPath) continue;
      const info = parseModInfo(fs.readFileSync(infoPath, 'utf8'));
      if (!info.id) continue;
      const prev = out.get(info.id);
      if (!prev || (!prev.versionFolder && vf)) out.set(info.id, { id: info.id, workshopId: item, root, dirs, versionFolders, versionFolder: vf, info });
    }
  }
  return out;
}

function walk(dir, out = [], depth = 0) {
  if (depth > 14 || !fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out, depth + 1);
    else out.push(p);
  }
  return out;
}

/** Each file the game sees, by its path from the mod's root (a version folder's copy wins over common/). */
function modFiles(dirs) {
  const files = new Map();
  for (const d of dirs) for (const f of walk(d)) files.set(path.relative(d, f).replace(/\\/g, '/'), f);
  return files;
}

// ------------------------------------------------------------------ what a mod adds, measured

const UI_DERIVE = /\b(ISPanel|ISPanelJoypad|ISCollapsableWindow|ISCollapsableWindowJoypad|ISUIElement|ISRichTextPanel|ISScrollingListBox)\s*:\s*derive\s*\(/;

/** Script blocks: module.item names (for collisions) and counts. */
export function readScripts(text) {
  const out = { items: [], recipes: 0, vehicles: 0, models: 0, sounds: 0 };
  const clean = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  let module = 'Base';
  let depth = 0;
  let moduleDepth = -1;
  const re = /([A-Za-z_][\w]*)\s+([\w.\-]+)\s*\{|\{|\}/g;
  let m;
  while ((m = re.exec(clean))) {
    if (m[0] === '}') {
      depth--;
      if (depth === moduleDepth) moduleDepth = -1;
      continue;
    }
    if (m[0] === '{') {
      depth++;
      continue;
    }
    const [kw, name] = [m[1].toLowerCase(), m[2]];
    if (kw === 'module' && moduleDepth < 0) {
      module = name;
      moduleDepth = depth;
    } else if (depth === moduleDepth + 1) {
      if (kw === 'item') out.items.push(`${module}.${name}`);
      else if (kw === 'craftrecipe' || kw === 'recipe' || kw === 'evolvedrecipe') out.recipes++;
      else if (kw === 'vehicle') out.vehicles++;
      else if (kw === 'model') out.models++;
      else if (kw === 'sound') out.sounds++;
    }
    depth++;
  }
  return out;
}

export function measureMod(entry) {
  const files = modFiles(entry.dirs);
  const adds = { items: 0, recipes: 0, vehicles: 0, models: 0, textures: 0, sounds: 0, sandbox_options: 0, lua_files: 0, ui_files: 0, translations: [], map_cells: 0, tile_packs: 0, java_jars: 0 };
  const itemNames = [];
  const langs = new Set();
  const mapFolders = new Map();
  const packs = [];
  let modelFiles = 0;
  let soundFiles = 0;
  for (const [rel, abs] of files) {
    const lower = rel.toLowerCase();
    if (lower.startsWith('media/scripts/') && lower.endsWith('.txt')) {
      const s = readScripts(fs.readFileSync(abs, 'utf8'));
      itemNames.push(...s.items);
      adds.recipes += s.recipes;
      adds.vehicles += s.vehicles;
      adds.models += s.models;
      adds.sounds += s.sounds;
    } else if (lower.endsWith('.lua')) {
      adds.lua_files++;
      const t = /\/translate\/([a-z]{2,3}(?:-[a-z]+)?)\//i.exec(rel);
      if (t) langs.add(t[1].toUpperCase());
      else if (UI_DERIVE.test(fs.readFileSync(abs, 'utf8'))) adds.ui_files++;
    } else if (/\/translate\/([a-z]{2,3}(?:-[a-z]+)?)\//i.test(rel) && /\.(txt|json)$/.test(lower)) {
      langs.add(/\/translate\/([a-z]{2,3}(?:-[a-z]+)?)\//i.exec(rel)[1].toUpperCase());
    } else if (lower.startsWith('media/textures/') && /\.(png|dds)$/.test(lower)) adds.textures++;
    else if (/^media\/models(_x)?\//.test(lower) && /\.(fbx|x|glb|gltf)$/.test(lower)) modelFiles++;
    else if (/^media\/sound(s)?\//.test(lower) && /\.(ogg|wav|bank|mp3)$/.test(lower)) soundFiles++;
    else if (lower === 'media/sandbox-options.txt') adds.sandbox_options = (fs.readFileSync(abs, 'utf8').match(/^\s*option\s+/gm) ?? []).length;
    else if (lower.startsWith('media/maps/') && lower.endsWith('.lotheader')) {
      const folder = rel.split('/')[2];
      mapFolders.set(folder, (mapFolders.get(folder) ?? 0) + 1);
    } else if (lower.startsWith('media/texturepacks/') && lower.endsWith('.pack')) packs.push(path.basename(rel, path.extname(rel)));
    else if (lower.endsWith('.jar')) adds.java_jars++;
  }
  adds.items = new Set(itemNames).size;
  adds.models += modelFiles;
  adds.sounds += soundFiles;
  adds.translations = [...langs].filter((l) => l !== 'EN').sort();
  adds.map_cells = [...mapFolders.values()].reduce((a, b) => a + b, 0);
  const tiledefs = (entry.info.tiledef ?? []).map((t) => Number(t.trim().split(/\s+/).pop())).filter(Number.isFinite);
  const infoPacks = (entry.info.pack ?? []).map((p) => p.trim());
  adds.tile_packs = new Set([...packs, ...infoPacks]).size;
  const zbs = [...files.keys()].some((k) => k.toLowerCase().endsWith('.jar.zbs'));
  return { adds, itemNames: [...new Set(itemNames)], mapFolders: [...mapFolders.keys()], tiledefs, packs: [...new Set([...packs, ...infoPacks])], signed: zbs, relFiles: [...files.keys()] };
}

export function kindsOf(entry, m, dependents) {
  const k = [];
  const a = m.adds;
  const info = entry.info;
  const requires = idList(info.require);
  if (info.javaJarFile || a.java_jars) k.push('java_zb');
  if (a.lua_files) k.push('lua');
  if (a.map_cells) k.push('map');
  if (a.tile_packs || m.tiledefs.length) k.push('tiles');
  if (a.items) k.push('items');
  if (a.vehicles) k.push('vehicles');
  if (a.ui_files) k.push('ui');
  if (a.models >= 50 && a.items < 10 && a.lua_files < 10) k.push('model_pack');
  if (a.sounds >= 20) k.push('sounds');
  if (a.translations.length && !a.items && a.lua_files <= a.translations.length * 2 && !info.javaJarFile) k.push('translation');
  if (dependents >= 3 || /\b(lib|library|framework|api)\b/i.test(`${info.name} ${info.id}`.replace(/([a-z])([A-Z])/g, '$1 $2'))) k.push('library');
  if (/\b(fix|patch|compat|bridge)\b/i.test(`${info.name}`) && requires.length) k.push('patch');
  return k;
}

// ------------------------------------------------------------------ privacy

/** Scrubs what could be personal from a line before it goes into a ficha. */
export function scrub(s) {
  if (s == null) return s;
  return String(s)
    .replace(/(^|[^A-Za-z0-9])[A-Za-z]:[\\/][^\s'"<>|]*/g, '$1<path>')
    .replace(/\/(home|Users)\/[^\s'"<>]*/gi, '<path>')
    .replace(/appdata[^\s'"<>]*/gi, '<path>');
}

/** The first string that still looks personal (the Rust side's ficha::personal_data). */
export function personalData(value) {
  const looks = (s) => /(^|[^A-Za-z0-9])[A-Za-z]:[\\/]/.test(s) || /[\\/](users|home)[\\/]/i.test(s) || /appdata/i.test(s);
  const walkV = (v) => {
    if (typeof v === 'string') return looks(v) ? v : null;
    if (Array.isArray(v)) {
      for (const x of v) {
        const r = walkV(x);
        if (r) return r;
      }
    } else if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) {
        if (looks(k)) return k;
        const r = walkV(x);
        if (r) return r;
      }
    }
    return null;
  };
  return walkV(value);
}

// ------------------------------------------------------------------ Steam, politely

function steamClient(cacheDir, spacing) {
  fs.mkdirSync(cacheDir, { recursive: true });
  let last = 0;
  let requests = 0;
  const key = (k) => crypto.createHash('sha1').update(k).digest('hex');
  async function get(url, { method = 'GET', body = null, ttlHours = 24 } = {}) {
    const file = path.join(cacheDir, key(method + url + (body ?? '')) + '.json');
    if (fs.existsSync(file)) {
      const c = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (Date.now() - c.at < ttlHours * 3600e3) return c.body;
    }
    const wait = last + spacing - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    requests++;
    const res = await fetch(url, {
      method,
      body,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PZModStudio-fichas/1)', ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    });
    if (res.status === 429 || res.status === 403 || res.status === 503) throw new Error(`Steam answered ${res.status}: stopping, try again later`);
    const text = await res.text();
    if (!res.ok) return null;
    fs.writeFileSync(file, JSON.stringify({ at: Date.now(), body: text }));
    return text;
  }
  return { get, count: () => requests };
}

async function workshopDetails(steam, ids) {
  if (!ids.length) return new Map();
  const body = new URLSearchParams({ itemcount: String(ids.length) });
  ids.forEach((id, i) => body.set(`publishedfileids[${i}]`, id));
  const text = await steam.get('https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/', { method: 'POST', body: body.toString() });
  const out = new Map();
  for (const d of JSON.parse(text ?? '{}').response?.publishedfiledetails ?? []) out.set(String(d.publishedfileid), d);
  return out;
}

const htmlText = (h) =>
  h
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .trim();

/** Comment blocks of a render answer or a discussion page: who (an account number, kept in memory only), when, the text. */
export function parseCommentBlocks(html) {
  const OPEN = 'class="commentthread_comment ';
  const starts = [];
  for (let i = html.indexOf(OPEN); i >= 0; i = html.indexOf(OPEN, i + 1)) starts.push(i);
  return starts
    .map((at, n) => {
      const block = html.slice(at, starts[n + 1] ?? html.length);
      const account = /data-miniprofile="(\d+)"/.exec(block)?.[1] ?? null;
      const when = Number(/data-timestamp="(\d+)"/.exec(block)?.[1]) || null;
      const t = block.indexOf('class="commentthread_comment_text"');
      const body = t >= 0 ? block.slice(block.indexOf('>', t) + 1) : '';
      const end = body.search(/<\/div>\s*<\/div>|<div class="commentthread_comment_footer|<\/div>\s*<div class="commentthread_comment_/);
      return { account, when, text: htmlText(end > 0 ? body.slice(0, end) : body) };
    })
    .filter((c) => c.text);
}

/** A discussion page's opening post. */
function parseOpeningPost(html) {
  const at = html.indexOf('class="forum_op');
  if (at < 0) return null;
  const block = html.slice(at, at + 20000);
  const account = /data-miniprofile="(\d+)"/.exec(block)?.[1] ?? null;
  const when = Number(/data-timestamp="(\d+)"/.exec(block)?.[1]) || null;
  const title = htmlText(/class="topic">([\s\S]*?)<\/div>/.exec(block)?.[1] ?? '');
  const content = htmlText(/class="content">([\s\S]*?)<\/div>/.exec(block)?.[1] ?? '');
  return { account, when, text: `${title}\n${content}`.trim() };
}

async function readThread(steam, id, creator, pages) {
  const out = { comments: [], total: 0, unavailable: null, discussions: 0, topics: [] };
  if (creator) {
    for (let p = 0; p < pages; p++) {
      const text = await steam.get(`https://steamcommunity.com/comment/PublishedFile_Public/render/${creator}/${id}/?start=${p * 50}&count=50`, { ttlHours: 24 });
      if (!text) break;
      const v = JSON.parse(text);
      if (!v.success) {
        out.unavailable = v.error ?? 'not public';
        break;
      }
      out.total = Number(v.total_count) || 0;
      const got = parseCommentBlocks(v.comments_html ?? '');
      out.comments.push(...got.map((c) => ({ ...c, where: 'comments' })));
      if ((p + 1) * 50 >= out.total || !got.length) break;
    }
  }
  const list = await steam.get(`https://steamcommunity.com/workshop/filedetails/discussions/${id}/`, { ttlHours: 24 });
  if (list) {
    const topics = [...list.matchAll(/href="(https:\/\/steamcommunity\.com\/workshop\/filedetails\/discussion\/\d+\/\d+\/)"[\s\S]{0,600}?class="forum_topic_name[^"]*">([\s\S]*?)<\/div>/g)].map((m) => ({ url: m[1], title: htmlText(m[2]) }));
    out.discussions = topics.length;
    const wanted = topics.filter((t) => /bug|error|crash|compat|conflict|issue|broken|not work|multiplayer|\bmp\b|server|4[12]\.\d/i.test(t.title)).slice(0, 2);
    out.topics = wanted.map((t) => t.url);
    for (const t of wanted) {
      const page = await steam.get(t.url, { ttlHours: 24 });
      if (!page) continue;
      const op = parseOpeningPost(page);
      if (op) out.comments.push({ ...op, where: 'discussion' });
      out.comments.push(...parseCommentBlocks(page).map((c) => ({ ...c, where: 'discussion' })));
    }
  }
  return out;
}

// ------------------------------------------------------------------ signals from what players say

const BROKEN = /\b(broken|not working|doesn'?t work|does not work|don'?t work|stopped working|crash(es|ed|ing)?|error(s)?|bug(ged|gy)?|exception|red box|black screen|freez(e|es|ing)|ctd|incompatible|no funciona|не работает|ошибк|não funciona|erro)\b/i;
const FIXED = /\b(fixed|works now|working now|working again|works again|resolved|solved|patched|solucionado|arreglado|исправ|corrigido)\b/i;
const MP = /\b(multiplayer|multi-player|\bmp\b|dedicated|server|co-?op|servidor|сервер)\b/i;
const ABANDONED = /\b(abandoned|dead mod|no longer (updated|maintained|supported)|discontinued|not maintained|author (is )?gone)\b/i;
const SUCCESSOR = /\b(new version|updated version|re-?upload(ed)?|successor|moved to|use this instead|continued here|fork(ed)?|new link)\b/i;
const CONFLICT = /\b(conflict(s|ing)?|incompatib\w*|clash(es)?|not compatible|doesn'?t work with|breaks with|broke with|together with)\b/i;
const ERROR_SIG = [
  /attempted index:?\s*\w+ of non-table/i,
  /attempted to call nil/i,
  /(Object tried to call nil in \w+)/i,
  /(java\.lang\.\w+(Exception|Error))/,
  /(No\w+Error|\w+Exception)\b[^\n]{0,40}/,
  /([\w\-]+\.lua:\d+)/,
  /(function: \w+ -- file: [\w.]+ line # \d+)/i,
];

/** The build a sentence names ("B42.13", "build 42.12.3", "42.22"): major.minor, or "41". */
export function buildsIn(text) {
  const out = new Set();
  for (const m of text.matchAll(/\b(?:b|build\s*)?(4[12])\.(\d{1,2})(?:\.\d+)?\b/gi)) out.add(`${m[1]}.${Number(m[2])}`);
  for (const m of text.matchAll(/\b(?:b|build\s*)(41|42)\b(?!\.)/gi)) out.add(m[1]);
  return [...out];
}

export function errorSignature(text) {
  for (const re of ERROR_SIG) {
    const m = re.exec(text);
    if (m) return scrub((m[1] ?? m[0]).trim()).split(/\s+/).slice(0, 8).join(' ').slice(0, 72);
  }
  return null;
}

/**
 * Signals from a thread: each kind (with its build / other mod / error) counted by different
 * players, the author's own word apart. `known` resolves exact mod ids and Workshop links.
 */
export function extractSignals(comments, { authorAccount, lastUpdate, known, threadUrl, selfIds }) {
  const groups = new Map();
  const add = (kind, extra, c) => {
    const key = [kind, extra.build ?? '', (extra.with ?? []).join('+'), extra.signature ?? ''].join('|');
    const g = groups.get(key) ?? { kind, ...extra, reporters: new Set(), by_author: false, first: null, last: null, authorSays: null, before: true };
    const isAuthor = authorAccount && c.account === authorAccount;
    if (isAuthor) g.by_author = true;
    else if (c.account) g.reporters.add(c.account);
    else g.reporters.add(`anon${groups.size}`);
    const d = dateOf(c.when);
    if (d && (!g.first || d < g.first)) g.first = d;
    if (d && (!g.last || d > g.last)) g.last = d;
    if (!lastUpdate || !c.when || c.when > lastUpdate) g.before = false;
    groups.set(key, g);
    return g;
  };
  const authorFixes = [];
  for (const c of comments) {
    const text = c.text;
    const isAuthor = authorAccount && c.account === authorAccount;
    const builds = buildsIn(text);
    const broken = BROKEN.test(text);
    const fixed = FIXED.test(text);
    if (isAuthor && fixed && c.when) authorFixes.push(c.when);
    const linked = [...text.matchAll(/filedetails\/\?id=(\d{6,})/g)].map((m) => m[1]).filter((w) => !selfIds.workshop.includes(w));
    // What it requires is talked about as a dependency, not a conflict.
    const own = (mid) => selfIds.mods.includes(mid) || (selfIds.requires ?? []).includes(mid);
    const namedIds = [...new Set(text.split(/[^\w\-]+/).filter((w) => w.length >= 6 && known.ids.has(w) && !own(w)))];
    // A mod named by its exact installed name: kept as the name said, never turned into an id.
    const lower = text.toLowerCase();
    const namedNames = [...(known.names ?? new Map())].filter(([n, [mid]]) => !own(mid) && !namedIds.includes(mid) && lower.includes(n)).map(([, [, name]]) => `named:${name}`);
    if (broken && !fixed) for (const b of builds.length ? builds : [null]) if (b) add('build_broken', { build: b }, c);
    if (fixed) for (const b of builds) add('build_fixed', { build: b }, c);
    if (!broken && !fixed && /\b(works?|working|runs|fine|no (issues|problems|errors))\b/i.test(text)) for (const b of builds) add('build_works', { build: b }, c);
    const sig = broken ? errorSignature(text) : null;
    if (sig) add('error', { signature: sig }, c);
    if (MP.test(text) && broken && !fixed) add('mp_broken', {}, c);
    else if (MP.test(text) && /\b(works?|working|fine|no problems?)\b/i.test(text) && !broken) add('mp_works', {}, c);
    if (CONFLICT.test(text) || (broken && (linked.length || namedIds.length))) {
      const withs = [...linked.map((w) => `workshop:${w}`), ...namedIds, ...namedNames];
      if (withs.length) add('conflict', { with: withs.slice(0, 3) }, c);
      else if (CONFLICT.test(text)) add('conflict', { with: [] }, c);
    }
    if (ABANDONED.test(text)) add('abandoned', {}, c);
    if (SUCCESSOR.test(text) && linked.length) add('successor', { with: linked.slice(0, 2).map((w) => `workshop:${w}`) }, c);
  }
  const out = [];
  for (const g of groups.values()) {
    const reporters = g.reporters.size;
    // One player's word on a build or a conflict is kept only with a second, or the author's.
    if (reporters < 2 && !g.by_author && g.kind !== 'error' && !(g.kind === 'conflict' && g.with?.length)) continue;
    const s = {
      kind: g.kind,
      ...(g.build ? { build: g.build } : {}),
      ...(g.with && g.with.length ? { with: g.with } : {}),
      ...(g.signature ? { signature: g.signature } : {}),
      reporters,
      by_author: g.by_author,
      first: g.first,
      last: g.last,
      before_last_update: g.before,
      prov: { by: 'reported_by_users', source: threadUrl, date: g.last, count: reporters },
    };
    if (['build_broken', 'error', 'mp_broken', 'conflict'].includes(g.kind)) {
      const fix = authorFixes.filter((w) => g.last && dateOf(w) >= g.last).sort()[0];
      if (fix) s.author_says = `fixed, in a reply of ${dateOf(fix)}`;
    }
    out.push(s);
  }
  const weight = (s) => (s.by_author ? 3 : 0) + s.reporters;
  return out.sort((a, b) => weight(b) - weight(a)).slice(0, 25);
}

/** What an author's description says about a successor or the end of the mod. */
export function descriptionSignals(description, selfIds, title = '') {
  const text = description ?? '';
  const out = {};
  const linked = [...text.matchAll(/filedetails\/\?id=(\d{6,})/g)].map((m) => m[1]).filter((w) => !selfIds.workshop.includes(w));
  // Said of the mod itself ("this mod is no longer updated", "[DEPRECATED]" in the title), not of
  // anything else the text mentions ("if files appear outdated").
  const ended =
    /[[(](deprecated|outdated|discontinued|abandoned|obsolete)[\])]/i.test(title) ||
    /\b(this (mod|version|item|page)|the mod) (is|has been) (now )?(deprecated|discontinued|abandoned|obsolete|no longer (being )?(updated|maintained|supported))\b/i.test(text) ||
    /\b(no longer (being )?(updated|maintained|supported)|development (has )?(ended|stopped))\b/i.test(text.slice(0, 600));
  if (ended) {
    out.ended = true;
    if (linked.length && /\b(new version|moved to|use the new|successor|replaced by|continued)\b/i.test(text)) out.successor = linked[0];
  }
  if (/\b(sp only|single ?player only|not (mp|multiplayer) compatible|doesn'?t work in (mp|multiplayer))\b/i.test(text)) out.mp = 'sp_only';
  else if (/\b(mp compatible|multiplayer compatible|works in (mp|multiplayer)|sp\s*\/\s*mp|mp\s*\/\s*sp)\b/i.test(text)) out.mp = 'ok';
  return out;
}

// ------------------------------------------------------------------ the ficha

const VIS = ['public', 'friends', 'private', 'unlisted'];

export function buildFicha(ctx) {
  const { entry, m, build, kinds, dependents, analysers, learned, workshop, thread, prerelease, sameItem, against } = ctx;
  const info = entry.info;
  const version = info.modversion ?? null;
  const measured = (extra = {}) => ({ by: 'measured', build, ...(version ? { mod_version: version } : {}), date: today(), ...extra });
  const author = () => ({ by: 'author', ...(version ? { mod_version: version } : {}), date: today() });
  const ws = (extra = {}) => ({ by: 'workshop', date: today(), source: `https://steamcommunity.com/sharedfiles/filedetails/?id=${entry.workshopId}`, ...extra });
  const f = { schema: 1, generated: today(), observed_on: { build, mod_version: version } };
  f.name = { value: info.name ?? entry.id, prov: author() };
  if (info.author) f.authors = { value: info.author.split(/[,;&]/).map((s) => s.trim()).filter(Boolean), prov: author() };
  f.workshop_ids = { value: [entry.workshopId], prov: measured({ note: undefined }) };
  if (sameItem.length) f.same_item = { value: sameItem.map((s) => s.id), prov: measured() };

  // Editions the same item ships that exclude each other: variants of one mod.
  const incompatible = idList(info.incompatible);
  const aliases = sameItem
    .filter((s) => incompatible.includes(s.id) || idList(s.info.incompatible).includes(entry.id))
    .map((s) => ({ id: s.id, kind: 'variant', name: s.info.name, note: 'the same Workshop item ships it; the two exclude each other', prov: author() }));
  if (aliases.length) f.aliases = aliases;

  f.kind = { value: kinds, prov: measured() };
  f.adds = { value: m.adds, prov: measured() };

  const declared = {
    requires: idList(info.require),
    incompatible,
    load_after: idList(info.loadModAfter),
    load_before: idList(info.loadModBefore),
    ...(info.loadFirst ? { load_first: info.loadFirst } : {}),
    ...(info.loadLast ? { load_last: info.loadLast } : {}),
    ...(info.category ? { category: info.category } : {}),
    ...(info.versionMin ? { version_min: info.versionMin } : {}),
    ...(info.versionMax ? { version_max: info.versionMax } : {}),
  };
  f.declared = { value: declared, prov: author() };

  // Builds: the author's range, the folders it ships, the installed build's rules, the pre-release's, the sessions.
  const builds = [];
  if (info.versionMin || info.versionMax) builds.push({ ...(info.versionMin ? { min: info.versionMin } : {}), ...(info.versionMax ? { max: info.versionMax } : {}), status: 'declared', note: 'versionMin/versionMax of mod.info', prov: author() });
  if (entry.versionFolders.length) builds.push({ min: entry.versionFolders[0], status: 'declared', note: `ships files for ${entry.versionFolders.join(', ')}`, prov: author() });
  if (analysers.loadable !== undefined) builds.push({ min: build, max: build, status: analysers.loadable ? 'loads' : 'not_loadable', note: entry.versionFolder ? `reads folder ${entry.versionFolder}` : undefined, prov: measured() });
  if (prerelease) {
    const st = prerelease.status;
    const status = st === 'blocked' || st === 'taken_down' ? 'not_loadable' : st === 'unknown' ? 'unknown' : 'loads';
    const why = st === 'blocked' ? (prerelease.version_max ? `versionMax ${prerelease.version_max}` : prerelease.reason ?? 'no folder it can read') : st === 'taken_down' ? `a mod it requires is blocked (${prerelease.by})` : st === 'ships_folder' ? `ships folder ${prerelease.folder}` : st === 'same' ? 'no folder of its own for it: loads what it loads now' : prerelease.reason;
    builds.push({ min: prerelease.target, max: prerelease.target, status, note: `pre-release folder rules: ${why}`, prov: measured({ build: prerelease.target }) });
  }
  for (const i of learned.issues) builds.push({ min: build, max: build, status: 'errors', note: i.title, prov: i.prov });
  if (workshop?.tags?.length) {
    const majors = workshop.tags.map((t) => /^Build (\d+)$/i.exec(t)?.[1]).filter(Boolean);
    for (const b of majors) builds.push({ min: b, max: b, status: 'declared', note: 'Workshop tag (uploaded for it, not proof it works on every patch)', prov: ws() });
  }
  f.builds = builds.map((b) => Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined)));

  // Conflicts measured against the list.
  const conflicts = [];
  const scope = `measured against a list of ${against} mods`;
  for (const c of analysers.functions) conflicts.push({ kind: 'same_function', with: c.with, what: c.what.slice(0, 6), count: c.what.length, ...(c.note ? { note: c.note } : {}), prov: measured({ source: scope }) });
  for (const c of analysers.files) conflicts.push({ kind: 'same_file', with: c.with, what: c.what.slice(0, 6), count: c.what.length, ...(c.note ? { note: c.note } : {}), prov: measured({ source: scope }) });
  for (const c of analysers.java) conflicts.push({ kind: c.kind, with: c.with, what: c.what.slice(0, 6), count: c.what.length, ...(c.note ? { note: c.note } : {}), prov: measured({ source: scope }) });
  for (const c of analysers.items) conflicts.push({ kind: 'same_item', with: c.with, what: c.what.slice(0, 6), count: c.what.length, note: 'both define the item: the one loaded last wins', prov: measured({ source: scope }) });
  for (const c of analysers.tiles) conflicts.push({ kind: c.kind, with: c.with, what: c.what, count: c.what.length, prov: measured({ source: scope }) });
  if (conflicts.length) f.conflicts = conflicts;

  // Multiplayer: what the author says, what the code does.
  const mp = [];
  const mpr = analysers.mp;
  const said = descriptionSignals(workshop?.description, { workshop: [entry.workshopId], mods: [entry.id] }, workshop?.title ?? '');
  if (mpr?.declared) mp.push({ verdict: mpr.declared === 'single_player' || mpr.declared === 'sp_only' ? 'sp_only' : mpr.declared === 'multiplayer' ? 'ok' : mpr.declared, note: 'its description says so', prov: author() });
  else if (said.mp) mp.push({ verdict: said.mp, note: 'its Workshop description says so', prov: ws() });
  if (mpr) {
    const unguarded = (mpr.findings ?? []).filter((x) => !x.guarded && !x.same_as_game);
    mp.push({
      verdict: mpr.verdict,
      findings: unguarded.length,
      ...(unguarded.length ? { note: `client code calls what the game does on the server: ${[...new Set(unguarded.map((x) => x.what))].slice(0, 3).join(', ')} (${unguarded.map((x) => `${x.path.split('/').pop()}:${x.line}`).slice(0, 3).join(', ')})` } : { note: `${mpr.files_checked} Lua files read; ${mpr.has_server_lua ? 'has server Lua' : 'no server Lua'}` }),
      prov: measured(),
    });
  }
  if (mp.length) f.mp = mp;

  if (analysers.javaMod || info.javaJarFile) {
    const j = analysers.javaMod ?? {};
    const classes = Object.keys(j.classes ?? {});
    f.java = {
      value: {
        ...(info.javaJarFile ? { jar: info.javaJarFile } : {}),
        ...(info.javaPkgName ? { package: info.javaPkgName } : {}),
        ...(info.ZBVersionMin ? { zombiebuddy_min: info.ZBVersionMin } : {}),
        classes_patched: classes.length,
        methods_patched: classes.reduce((n, c) => n + (j.classes[c]?.length ?? 0), 0),
        patches_in_code: Array.isArray(j.patches_in_code) ? j.patches_in_code.length > 0 : !!j.patches_in_code,
        links_broken: analysers.links?.total ?? 0,
        signed: m.signed,
      },
      prov: measured(),
    };
  }
  if (m.mapFolders.length || m.tiledefs.length || m.packs.length) {
    f.map = { value: { folders: m.mapFolders, cells: m.adds.map_cells, tiledefs: m.tiledefs, packs: m.packs, needs_save_maps: m.mapFolders.length > 0 }, prov: measured() };
  }
  if (analysers.api) {
    const a = analysers.api;
    f.api = { value: { lua_files: a.files_checked, calls_checked: a.calls_checked, missing: a.findings.length, examples: a.findings.slice(0, 5).map((x) => `${x.kind}:${x.name}`) }, prov: measured() };
  }
  if (analysers.security) {
    const rules = {};
    for (const x of analysers.security.findings ?? []) rules[x.rule] = (rules[x.rule] ?? 0) + 1;
    f.security = { value: { risk: analysers.security.risk ?? 'none', rules }, prov: measured({ note: undefined }) };
  }
  if (workshop) {
    f.workshop = {
      value: {
        created: dateOf(workshop.time_created),
        updated: dateOf(workshop.time_updated),
        tags: (workshop.tags ?? []).map((t) => t.tag ?? t).filter(Boolean),
        subscribers: Number(workshop.lifetime_subscriptions ?? workshop.subscriptions ?? 0),
        visibility: workshop.banned ? 'removed' : VIS[workshop.visibility] ?? 'public',
        thread: `https://steamcommunity.com/sharedfiles/filedetails/comments/${entry.workshopId}`,
      },
      prov: ws(),
    };
    if (said.ended) f.successor = { ...(said.successor ? { workshop_id: said.successor } : {}), why: said.successor ? 'reupload' : 'abandoned', note: "its author's description says it is no longer kept up", prov: ws() };
  }
  if (learned.issues.length) f.issues = learned.issues;
  if (thread?.signals?.length) f.signals = thread.signals;
  if (dependents) f.required_by = { value: dependents, prov: measured({ source: scope }) };
  return JSON.parse(JSON.stringify(f));
}

/** The registry a ficha lives in: the old fields for the readers that know only those, and the ficha. */
export function registryOf(entry, ficha) {
  const info = entry.info;
  return {
    id: entry.id,
    name: info.name ?? entry.id,
    workshop_id: entry.workshopId,
    authors: ficha.authors?.value ?? [],
    builds: [...new Set((ficha.builds ?? []).map((b) => /^(\d{2})/.exec(b.min ?? b.max ?? '')?.[1]).filter(Boolean))],
    requires: idList(info.require),
    incompatible: [],
    load_after: [],
    issues: [],
    ficha,
  };
}

// ------------------------------------------------------------------ plain text for a person

export function fichaText(r) {
  const f = r.ficha;
  const L = [];
  const p = (prov) => {
    if (!prov) return '';
    const bits = [prov.by.replace(/_/g, ' ')];
    if (prov.count) bits.push(`${prov.count}${prov.by === 'seen_in_sessions' ? ' sessions' : prov.by === 'reported_by_users' ? ' players' : ''}`);
    if (prov.build) bits.push(`build ${prov.build}`);
    if (prov.mod_version) bits.push(`mod ${prov.mod_version}`);
    if (prov.date && prov.by !== 'measured' && prov.by !== 'author') bits.push(prov.date);
    return ` [${bits.join(', ')}]`;
  };
  L.push(`## ${f.name?.value ?? r.id} (\`${r.id}\`)`, '');
  L.push(`- Workshop: ${f.workshop_ids?.value?.join(', ') ?? '-'}${f.same_item ? `; the same item also ships: ${f.same_item.value.join(', ')}` : ''}`);
  if (f.authors) L.push(`- Author: ${f.authors.value.join(', ')}${p(f.authors.prov)}`);
  L.push(`- Measured on build ${f.observed_on?.build ?? '?'}, mod version ${f.observed_on?.mod_version ?? '?'}`);
  L.push(`- What it is: ${f.kind?.value?.join(', ') || '-'}${p(f.kind?.prov)}`);
  const a = f.adds?.value ?? {};
  const adds = Object.entries(a).filter(([k, v]) => (Array.isArray(v) ? v.length : v) && k !== 'translations').map(([k, v]) => `${v} ${k.replace(/_/g, ' ')}`);
  if (a.translations?.length) adds.push(`translations: ${a.translations.join(' ')}`);
  L.push(`- What it adds: ${adds.join(', ') || 'nothing countable'}${p(f.adds?.prov)}`);
  if (f.required_by) L.push(`- Required by ${f.required_by.value} other mods${p(f.required_by.prov)}`);
  for (const al of f.aliases ?? []) L.push(`- Also: \`${al.id}\` (${al.kind}${al.name ? `, "${al.name}"` : ''}) - ${al.note}${p(al.prov)}`);
  if (f.successor) L.push(`- Successor: ${f.successor.id ?? ''}${f.successor.workshop_id ? `Workshop ${f.successor.workshop_id}` : ''} (${f.successor.why}) - ${f.successor.note ?? ''}${p(f.successor.prov)}`);
  const d = f.declared?.value ?? {};
  const decl = ['requires', 'incompatible', 'load_after', 'load_before'].filter((k) => d[k]?.length).map((k) => `${k.replace('_', ' ')}: ${d[k].join(', ')}`);
  for (const k of ['load_first', 'load_last', 'category', 'version_min', 'version_max']) if (d[k]) decl.push(`${k.replace('_', ' ')}: ${d[k]}`);
  L.push(`- Declared in mod.info: ${decl.join('; ') || 'nothing'}${p(f.declared?.prov)}`);
  L.push('', '**Builds**', '');
  for (const b of f.builds ?? []) L.push(`- ${b.min ?? '…'}${b.max && b.max !== b.min ? `–${b.max}` : ''}: **${b.status}**${b.note ? ` - ${b.note}` : ''}${p(b.prov)}`);
  if (f.mp?.length) {
    L.push('', '**Multiplayer**', '');
    for (const v of f.mp) L.push(`- ${v.verdict}${v.findings ? ` (${v.findings} unguarded calls)` : ''}${v.note ? ` - ${v.note}` : ''}${p(v.prov)}`);
  }
  if (f.java) {
    const j = f.java.value;
    L.push('', '**Java**', '', `- ${j.jar ?? '(no jar named)'}${j.package ? `, package ${j.package}` : ''}${j.zombiebuddy_min ? `, ZombieBuddy ${j.zombiebuddy_min}+` : ''}; patches ${j.classes_patched} game classes / ${j.methods_patched} methods${j.patches_in_code ? '; also patches from its own code' : ''}; ${j.links_broken} links broken on this build; signed: ${j.signed ? 'yes' : 'no'}${p(f.java.prov)}`);
  }
  if (f.map) L.push('', '**Map / tiles**', '', `- folders: ${f.map.value.folders.join(', ') || '-'}; cells: ${f.map.value.cells}; tiledefs: ${f.map.value.tiledefs.join(', ') || '-'}; packs: ${f.map.value.packs.join(', ') || '-'}${p(f.map.prov)}`);
  if (f.api || f.security) {
    L.push('', '**Code checks**', '');
    if (f.api) L.push(`- Calls the build does not have: ${f.api.value.missing} of ${f.api.value.calls_checked} in ${f.api.value.lua_files} files${f.api.value.examples.length ? ` (${f.api.value.examples.join(', ')})` : ''}${p(f.api.prov)}`);
    if (f.security) L.push(`- Beyond modding (heuristics): risk ${f.security.value.risk}${Object.keys(f.security.value.rules).length ? `: ${Object.entries(f.security.value.rules).map(([k, v]) => `${k} x${v}`).join(', ')}` : ''}${p(f.security.prov)}`);
  }
  if (f.conflicts?.length) {
    L.push('', '**Conflicts measured**', '');
    for (const c of f.conflicts) L.push(`- ${c.kind} with ${c.with.join(', ')}: ${c.count} (${c.what.join(', ')}${c.count > c.what.length ? ', …' : ''})${c.note ? ` - ${c.note}` : ''}${p(c.prov)}`);
  }
  if (f.issues?.length) {
    L.push('', '**Known issues (seen on this PC)**', '');
    for (const i of f.issues) L.push(`- ${i.title}${i.note ? ` (${i.note})` : ""}${i.file ? ` (${i.file}${i.line ? `:${i.line}` : ''})` : ''}${i.log ? ` - \`${i.log}\`` : ''}; ${i.lifecycle ? Object.entries(i.lifecycle).map(([k, v]) => `${k.replace(/_/g, ' ')} ${v}`).join(', ') : ''}${p(i.prov)}`);
  }
  if (f.workshop) {
    const w = f.workshop.value;
    L.push('', '**Workshop**', '', `- created ${w.created}, updated ${w.updated}, ${w.subscribers} subscribers, ${w.visibility}; tags: ${w.tags.join(', ') || '-'}${p(f.workshop.prov)}`, `- Thread: ${w.thread}`);
  }
  if (f.signals?.length) {
    L.push('', '**What players say (signals, not facts)**', '');
    for (const s of f.signals) {
      L.push(`- ${s.kind}${s.build ? ` ${s.build}` : ''}${s.with?.length ? ` with ${s.with.join(', ')}` : ''}${s.signature ? ` "${s.signature}"` : ''}: ${s.reporters} player${s.reporters === 1 ? '' : 's'}${s.by_author ? ' + the author' : ''}, ${s.first ?? '?'} to ${s.last ?? '?'}${s.before_last_update ? ' (all before its last update)' : ''}${s.author_says ? `; author: ${s.author_says}` : ''}`);
    }
  }
  L.push('');
  return L.join('\n');
}

// ------------------------------------------------------------------ the run

function readActive(zomboid) {
  const p = path.join(zomboid, 'mods', 'default.txt');
  if (!fs.existsSync(p)) return [];
  return fs.readFileSync(p, 'utf8').split(/\r?\n/).map((l) => /^\s*mod\s*=\s*(.*?),?\s*$/.exec(l)?.[1]?.replace(/^\\+/, '')).filter(Boolean);
}

function groupByOthers(entries) {
  // entries: { with: [..], what: string, note? } -> grouped by the set of other mods.
  const g = new Map();
  for (const e of entries) {
    const key = [...e.with].sort().join('+');
    const x = g.get(key) ?? { with: [...e.with].sort(), what: [], notes: new Set() };
    x.what.push(e.what);
    if (e.note) x.notes.add(e.note);
    g.set(key, x);
  }
  return [...g.values()].map((x) => ({ with: x.with, what: [...new Set(x.what)], note: [...x.notes].join('; ') || undefined }));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  if (!args.out) throw new Error('--out <folder> is required');
  const mcp = mcpClient(args.mcp ?? path.join(repo, 'pz-mcp-server.exe'));
  await mcp.init();
  const paths = await mcp.call('get_studio_paths', {});
  const zomboid = args.zomboid ?? paths.user_zomboid_dir;
  const workshopDir = args.workshop ?? paths.workshop_dir;
  const z = { user_zomboid_dir: zomboid, workshop_dir: workshopDir };
  const archive = await mcp.call('game_code_archive', {});
  const build = archive.installed ?? '42';
  console.log(`Build ${build}; reading the Workshop folder...`);
  const disk = scanWorkshop(workshopDir, build);
  const active = readActive(zomboid);
  const targets = (args.allActive ? active : args.mods).filter((id) => {
    if (disk.has(id)) return true;
    console.log(`  ${id}: not a Workshop mod on this PC (local mods are personal): left out`);
    return false;
  });
  const against = active.filter((id) => disk.has(id));
  console.log(`${targets.length} mod(s); conflicts measured against ${against.length} Workshop mods of the list.`);

  // Dependents among every installed Workshop mod.
  const dependents = new Map();
  for (const e of disk.values()) for (const r of idList(e.info.require)) dependents.set(r, (dependents.get(r) ?? 0) + 1);

  // The analysers, once for the whole set.
  const [mpAll, jpAll, linksAll, secAll, apiAll, overrides, vfs, installed, learnedSum] = await Promise.all([
    mcp.call('mp_check_mods', { mod_ids: targets, ...z }),
    mcp.call('java_patches', { mod_ids: against, detail: false, ...z }),
    mcp.call('java_links', { mod_ids: targets, ...z }),
    mcp.call('scan_mod_security', { mod_ids: targets, ...z }),
    mcp.call('check_mod_api', { mod_ids: targets, active_mod_ids: against, ...z }),
    mcp.call('function_overrides', { active_mod_ids: against, ...z }),
    mcp.call('scan_mod_conflicts', { ...z }),
    mcp.call('list_installed_mods', { ...z }),
    mcp.call('learned_on_this_pc', { ...z }),
  ]);
  const pre = args.prerelease ? await mcp.call('prerelease_readiness', { target: args.prerelease, ...z }) : null;
  const learnedFile = path.join(zomboid, 'PZModStudio_Learned.json');
  const learnedRaw = fs.existsSync(learnedFile) ? JSON.parse(fs.readFileSync(learnedFile, 'utf8')) : { errors: [] };
  const installedBy = new Map((installed.mods ?? []).map((x) => [x.id, x]));

  // Item and tile collisions across the list.
  const measures = new Map();
  for (const id of against) measures.set(id, measureMod(disk.get(id)));
  for (const id of targets) if (!measures.has(id)) measures.set(id, measureMod(disk.get(id)));
  const itemOwners = new Map();
  const tiledefOwners = new Map();
  for (const id of against) {
    for (const it of measures.get(id).itemNames) (itemOwners.get(it) ?? itemOwners.set(it, []).get(it)).push(id);
    for (const t of measures.get(id).tiledefs) (tiledefOwners.get(t) ?? tiledefOwners.set(t, []).get(t)).push(id);
  }

  let steam = null;
  if (args.steam) steam = steamClient(args.steamCache ?? path.join(os.tmpdir(), 'pz-fichas-steam'), args.spacing);
  const details = steam ? await workshopDetails(steam, [...new Set(targets.map((id) => disk.get(id).workshopId))]) : new Map();
  const knownIds = new Set(disk.keys());
  // Installed mods' exact names (long enough not to be a common phrase), for conflicts a comment names.
  const knownNames = new Map();
  for (const e of disk.values()) {
    const name = (e.info.name ?? '').trim();
    if (name.length >= 10) knownNames.set(name.toLowerCase(), [e.id, name]);
  }
  // What a mod requires, and what those require.
  const requiresOf = (id, seen = new Set()) => {
    for (const r of idList(disk.get(id)?.info.require)) if (!seen.has(r)) (seen.add(r), requiresOf(r, seen));
    return [...seen];
  };

  fs.mkdirSync(args.out, { recursive: true });
  const written = [];
  for (const id of targets) {
    const entry = disk.get(id);
    const m = measures.get(id);
    const sameItem = [...disk.values()].filter((e) => e.workshopId === entry.workshopId && e.id !== id);

    // Function overrides that matter: someone replaces without calling the original, or cuts it off.
    const fns = [];
    for (const fn of Array.isArray(overrides) ? overrides : []) {
      const mine = fn.redefinitions.filter((r) => r.mod_id === id);
      if (!mine.length) continue;
      const others = [...new Set(fn.redefinitions.filter((r) => r.mod_id !== id).map((r) => r.mod_id))];
      if (!others.length) continue;
      // The mod that defines a function first owns it: its own definitions are no conflict.
      const replacing = fn.redefinitions.filter((r) => r.mod_id !== fn.owner && !r.keeps_original);
      const cut = (fn.cut ?? []).map((c) => c.mod_id ?? c);
      if (!replacing.length && !cut.length) continue;
      const winner = fn.winner?.mod_id ?? fn.winner;
      const whose = fn.owner ? (fn.owner === id ? 'its own' : `${fn.owner}'s`) : "the game's";
      const note = cut.includes(id)
        ? `its change is cut off by ${winner ?? 'a later mod'}`
        : winner === id && cut.length
          ? `it cuts off ${cut.join(', ')}`
          : replacing.some((r) => r.mod_id === id)
            ? `it replaces ${whose} function without calling the one before`
            : `${[...new Set(replacing.map((r) => r.mod_id))].join(', ')} replace${replacing.length === 1 ? 's' : ''} ${whose} function without calling the one before`;
      fns.push({ with: others, what: fn.function, note });
    }
    // Same files (not counting identical copies).
    const files = [];
    for (const c of vfs.conflicts ?? []) {
      const mods = [...new Set((c.competing_files ?? []).map((x) => x.mod_id))];
      if (!mods.includes(id) || mods.length < 2) continue;
      if (c.is_identical_noise) continue;
      const contents = new Set((c.competing_files ?? []).map((x) => x.content));
      if (contents.size === 1) continue;
      files.push({ with: mods.filter((x) => x !== id), what: c.relative_path, note: mods[mods.length - 1] === id ? 'its copy is the one loaded (last)' : 'another copy is loaded over it' });
    }
    const java = [];
    for (const o of jpAll.overlaps ?? []) {
      if (!(o.mods ?? []).some((x) => x.mod_id === id) || o.owner_mod) continue;
      // ZombieBuddy patches the game to load Java mods: sharing a class with it is no conflict.
      const others = o.mods.map((x) => x.mod_id).filter((x) => x !== id && x !== 'ZombieBuddy');
      if (!others.length) continue;
      java.push({ kind: o.kind === 'same_method' ? 'same_java_method' : 'same_java_class', with: others, what: o.kind === 'same_method' ? `${o.target_class}#${o.methods.join(',')}` : o.target_class, note: o.delegations_meet ? 'both replace the method: only one runs' : undefined });
    }
    // Same method: each group of mods apart. Same class, other methods: one line, rarely a problem.
    const sameClass = java.filter((x) => x.kind === 'same_java_class');
    const javaGroups = [
      ...groupByOthers(java.filter((x) => x.kind === 'same_java_method')).map((g) => ({ ...g, kind: 'same_java_method' })),
      ...(sameClass.length ? [{ kind: 'same_java_class', with: [...new Set(sameClass.flatMap((x) => x.with))].sort(), what: sameClass.map((x) => x.what), note: 'other methods of the same classes: rarely a problem' }] : []),
    ];
    const items = [];
    for (const it of m.itemNames) {
      const owners = [...new Set(itemOwners.get(it) ?? [])].filter((x) => x !== id);
      if (owners.length) items.push({ with: owners, what: it });
    }
    const tiles = [];
    for (const t of m.tiledefs) {
      const owners = [...new Set(tiledefOwners.get(t) ?? [])].filter((x) => x !== id);
      if (owners.length) tiles.push({ kind: 'same_tiledef', with: owners, what: [String(t)] });
    }

    // Learned: errors seen in 5+ sessions with the mod on.
    const hist = await mcp.call('brain_mod_history', { mod_id: id, ...z });
    const issues = [];
    for (const e of hist.errors ?? []) {
      if ((e.seen ?? 0) < SEEN_SESSIONS_MIN) continue;
      const raw = (learnedRaw.errors ?? []).find((x) => x.mod_id === id && x.key === e.key);
      const version = raw?.version ?? null;
      issues.push({
        title: e.title,
        ...(e.file ? { file: e.file } : {}),
        ...(e.line ? { line: e.line } : {}),
        ...(e.sample ? { log: scrub(e.sample).slice(0, 200) } : {}),
        fix: { kind: 'none' },
        ...(e.stopped ? { note: `Not seen since ${dateOf(e.last)}: it stopped on the PC that saw it (an update of the mod or of the game, or a fix made there).` } : {}),
        build: learnedSum.summary?.build ?? build.split('.').slice(0, 2).join('.'),
        date: dateOf(e.last),
        source: `PZ Mod Studio: seen in ${e.seen} of ${e.on} sessions with it on${version ? `, mod version ${version}` : ''}`,
        status: 'verified',
        ...(version && !/^files of/.test(version) ? { mod_versions: [version] } : {}),
        builds: [learnedSum.summary?.build ?? build.split('.').slice(0, 2).join('.')],
        prov: { by: 'seen_in_sessions', count: e.seen, build: learnedSum.summary?.build ?? build, ...(version ? { mod_version: version } : {}), date: dateOf(e.last) },
        lifecycle: { reported: dateOf(e.first), last_seen: dateOf(e.last), ...(e.stopped ? { last_verified_needed: dateOf(e.last) } : { last_verified_needed: today() }) },
      });
    }
    const learnedErrorsBelow = (hist.errors ?? []).filter((e) => (e.seen ?? 0) < SEEN_SESSIONS_MIN).length;

    // Workshop and its thread.
    const det = details.get(entry.workshopId);
    let thread = null;
    if (steam && det) {
      try {
        const creatorAccount = det.creator ? String(BigInt(det.creator) - 76561197960265728n) : null;
        const t = await readThread(steam, entry.workshopId, det.creator, args.commentPages);
        const threadUrl = `https://steamcommunity.com/sharedfiles/filedetails/comments/${entry.workshopId}`;
        const signals = extractSignals(t.comments, { authorAccount: creatorAccount, lastUpdate: det.time_updated, known: { ids: knownIds, names: knownNames }, threadUrl, selfIds: { workshop: [entry.workshopId], mods: [id, ...sameItem.map((s) => s.id)], requires: requiresOf(id) } });
        thread = { signals, read: t.comments.length, total: t.total, discussions: t.discussions, topics: t.topics.length, unavailable: t.unavailable };
      } catch (e) {
        console.log(`  ${id}: Steam: ${e.message}`);
        if (/stopping/.test(e.message)) steam = null;
      }
    }

    const preMod = pre?.mods?.find((x) => x.mod_id === id);
    const ficha = buildFicha({
      entry,
      m,
      build,
      kinds: kindsOf(entry, m, dependents.get(id) ?? 0),
      dependents: dependents.get(id) ?? 0,
      against: against.length,
      sameItem,
      analysers: {
        loadable: installedBy.get(id)?.loadable_on_installed_build,
        mp: (mpAll.reports ?? []).find((x) => x.mod_id === id),
        javaMod: (jpAll.mods ?? []).find((x) => x.mod_id === id),
        links: (Array.isArray(linksAll) ? linksAll : []).find((x) => x.mod_id === id),
        security: (Array.isArray(secAll) ? secAll : []).find((x) => x.mod_id === id),
        api: (Array.isArray(apiAll) ? apiAll : []).find((x) => x.mod_id === id),
        functions: groupByOthers(fns),
        files: groupByOthers(files),
        java: javaGroups,
        items: groupByOthers(items),
        tiles,
      },
      learned: { issues },
      workshop: det,
      thread,
      prerelease: preMod ? { ...preMod, target: pre.to } : null,
    });
    const registry = registryOf(entry, ficha);
    const leak = personalData(registry);
    if (leak) throw new Error(`${id}: the ficha still holds something personal (${leak.slice(0, 60)}): not written`);
    fs.writeFileSync(path.join(args.out, `${id}.json`), JSON.stringify(registry, null, 2) + '\n');
    written.push({ registry, thread, learnedErrorsBelow });
    console.log(`  ${id}: written${thread ? ` (${thread.read} posts read, ${thread.signals.length} signals)` : ''}`);
  }
  mcp.close();

  const readme = [
    '# Mod fichas: samples',
    '',
    `Made ${today()} by scripts/mod-fichas.js on build ${build}${args.prerelease ? `, with the pre-release ${args.prerelease}'s folder rules` : ''}. Conflicts measured against the ${against.length} Workshop mods of the list. ${steam ? `Steam read one request at a time, ${args.spacing / 1000} s apart (${steam.count()} requests, the rest from the cache).` : 'Steam not read.'}`,
    '',
    'Each fact ends with where it comes from: measured (the Studio read the files), author (mod.info), workshop (Steam), seen in sessions (this PC\'s logs, 5+ sessions), reported by users (the Workshop thread: a signal, never a finding).',
    '',
    ...written.map(({ registry, thread, learnedErrorsBelow }) =>
      fichaText(registry) +
        (thread ? `\n_Thread: ${thread.read} posts read of ${thread.total} comments${thread.discussions ? `, ${thread.topics} of ${thread.discussions} discussions` : ''}${thread.unavailable ? `; comments not public (${thread.unavailable})` : ''}._\n` : '') +
        (learnedErrorsBelow ? `\n_${learnedErrorsBelow} other error(s) seen on this PC fewer than ${SEEN_SESSIONS_MIN} times: left out._\n` : ''),
    ),
  ].join('\n');
  fs.writeFileSync(path.join(args.out, 'README.md'), readme);
  console.log(`Wrote ${written.length} ficha(s) and README.md to ${args.out}.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
