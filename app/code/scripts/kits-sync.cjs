#!/usr/bin/env node
/**
 * Brings PZ Kit Forge's UI kits into the app as selectable looks: `npm run kits:sync`.
 *
 * For every theme Forge lists, its CLI builds the kit into a temporary folder (or, when the CLI
 * cannot run, the kit already built in Forge's out/<theme>/ is used) and the files the app needs are
 * copied into public/kits/<theme>/:
 *   tokens.css, kit.css   Forge's own, with `[data-theme="<t>"]` renamed `[data-kit="<t>"]` (the app
 *                         already has a theme called "survival" on <html data-theme>)
 *   icons.svg             only the icon/state symbols and the defs they use (what the app inlines)
 *   frame-recipe.json     as built
 *   frame-border.js       the recipe's runtime border function as an ES module (the app's CSP has
 *                         no eval, so it is loaded as a script file)
 *   roles.json            when the kit has one: the app roles (src/theme/roles.css) its kit.css draws
 *   backdrop.*, backdrop-lite.*, display.*   when the kit has them: its own picture behind
 *                         everything (and a light one for "fewer effects"; WebP, PNG, JPEG or AVIF,
 *                         up to 3 MB each) and its title font
 *   sounds/<kind>.wav|ogg when the kit has them: its interface sounds, any of the 36 kinds in
 *                         src/services/soundKinds.ts, up to 300 KB each; a kit's sound wins over the
 *                         look's sound pack for its kind (Forge's packs: public/sounds/<pack>/, written
 *                         by `npm run sounds:sync`, scripts/sounds-sync.mts; their four stereo stingers
 *                         as Ogg Opus, encoded by Edge. Music is not per kit: `npm run music:sync`,
 *                         scripts/music-sync.mts, writes public/music/<id>.ogg and music.json)
 *   devices/<name>.svg|png when the kit has them: its own Hub device frames (src/theme/deviceFrames.ts
 *                         HUB_DEVICES: paper, folder, clip, tv, crate, metal, tableradio, terminal,
 *                         mirror, parchment, crt, radio), up to 300 KB each; its kit.css draws them
 * and public/kits/manifest.json records Forge's commit, the themes, their recolour options and sizes.
 *
 * Forge is never written to. Without Forge the kits already in the repo stay as they are.
 * The engine: PZ_KIT_FORGE, else the Studio's own copy in app/engine/ (Forge exports it there; the
 * Studio draws its kits in app/engine/kits/), else ../PZ Kit Forge beside this repo.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { scaleFontSizes } = require('./font-scale.cjs');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'public', 'kits');
const OWN_ENGINE = path.join(ROOT, '..', 'engine');
const FORGE = path.resolve(
  process.env.PZ_KIT_FORGE || (fs.existsSync(path.join(OWN_ENGINE, 'src', 'cli.js')) ? OWN_ENGINE : path.join(ROOT, '..', '..', '..', 'PZ Kit Forge')),
);
/** The engine copy's record of the Forge commit it came from (app/engine/ENGINE-VERSION.json). */
const engineVersion = () => {
  try {
    return JSON.parse(fs.readFileSync(path.join(FORGE, 'ENGINE-VERSION.json'), 'utf8'));
  } catch {
    return null;
  }
};
const LIMIT_BYTES = 25 * 1024 * 1024;
/** What one backdrop picture and one sound may weigh (src/theme/kits.ts says the same). */
const BACKDROP_MAX_BYTES = 3 * 1024 * 1024;
const SOUND_MAX_BYTES = 300 * 1024;
const DEVICE_MAX_BYTES = 300 * 1024;
/** The Hub's device frames a kit may draw (src/theme/deviceFrames.ts HUB_DEVICES says the same). */
const DEVICE_NAMES = ['paper', 'folder', 'clip', 'tv', 'crate', 'metal', 'tableradio', 'terminal', 'mirror', 'parchment', 'crt', 'radio'];
/** The app's interface sounds (src/services/soundKinds.ts SOUND_KINDS). */
const SOUND_KINDS = [
  'hover', 'click', 'toggle-on', 'toggle-off', 'sub-in', 'sub-out', 'open', 'close', 'success', 'error', 'danger', 'notify',
  'menu-open', 'menu-pick', 'tab', 'drag', 'drop', 'dialog-open', 'dialog-close', 'game-start', 'game-closed', 'download-done',
  'key-press', 'key-select', 'slide-on', 'slide-off', 'scan', 'scan-loop', 'lcd-tick', 'tape', 'crt-on', 'game-crashed',
  'stinger-win', 'stinger-lose', 'stinger-notify', 'stinger-level-up',
];
const soundBase = (kind) => kind;

const log = (...a) => console.log('[kits]', ...a);

if (!fs.existsSync(path.join(FORGE, 'src', 'cli.js')) && !fs.existsSync(path.join(FORGE, 'out'))) {
  log(`PZ Kit Forge not found at ${FORGE}; the kits in public/kits stay as they are.`);
  process.exit(0);
}

const run = (args, opts = {}) => execFileSync(process.execPath, [path.join(FORGE, 'src', 'cli.js'), ...args], { cwd: FORGE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts });

const git = (args) => {
  try {
    return execFileSync('git', args, { cwd: FORGE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
};

/** Theme keys: Forge's `themes` command, else its themes/*.json. */
function themeKeys() {
  try {
    const keys = run(['themes'])
      .split(/\r?\n/)
      .map((l) => l.trim().split(/\s+/)[0])
      .filter((k) => k && /^[a-z][a-z0-9-]*$/.test(k) && fs.existsSync(path.join(FORGE, 'themes', `${k}.json`)));
    if (keys.length) return { keys, cli: true };
  } catch {
    // fall through
  }
  const dir = path.join(FORGE, 'themes');
  const keys = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)) : [];
  return { keys, cli: false };
}

/** Builds one theme with the CLI into tmp; returns the folder with its files, or Forge's out/<t>. */
function builtFolder(key, tmp, cliOk) {
  if (cliOk) {
    try {
      run(['build', '--theme', key, '--out', tmp]);
      const dir = path.join(tmp, key);
      if (fs.existsSync(path.join(dir, 'kit.css'))) return { dir, source: 'cli' };
    } catch (e) {
      log(`${key}: the CLI failed (${String(e.message || e).split('\n')[0]}); using out/${key}`);
    }
  }
  const dir = path.join(FORGE, 'out', key);
  if (fs.existsSync(path.join(dir, 'kit.css'))) return { dir, source: 'out' };
  return null;
}

/** `[data-theme="x"]` -> `[data-kit="x"]`, for every theme key. */
const renameScope = (css) => css.replace(/\[data-theme=(["'])([a-z][a-z0-9-]*)\1\]/g, '[data-kit="$2"]');

/** The icon and state symbols, and every def they use (transitively), as a small sprite. */
function iconSprite(src) {
  const tagRe = /<(\/?)([a-zA-Z][\w:-]*)([^>]*?)(\/?)>|<!--[\s\S]*?-->/g;
  const items = [];
  let depth = 0;
  let start = -1;
  let inDefs = false;
  let curId = null;
  let m;
  while ((m = tagRe.exec(src))) {
    if (m[0].startsWith('<!--')) continue;
    const close = m[1] === '/';
    const self = m[4] === '/';
    const name = m[2];
    if (!close) {
      if (depth === 1 && name === 'defs' && !self) {
        inDefs = true;
        depth++;
        continue;
      }
      const lvl = inDefs ? 2 : 1;
      if (depth === lvl) {
        start = m.index;
        const idm = /\bid="([^"]+)"/.exec(m[3]);
        curId = idm ? idm[1] : null;
      }
      if (self) {
        if (depth === lvl) items.push({ id: curId, name, txt: src.slice(start, tagRe.lastIndex) });
      } else depth++;
    } else {
      depth--;
      if (inDefs && depth === 1 && name === 'defs') {
        inDefs = false;
        continue;
      }
      const lvl = inDefs ? 2 : 1;
      if (depth === lvl) items.push({ id: curId, name, txt: src.slice(start, tagRe.lastIndex) });
    }
  }
  const byId = new Map(items.filter((i) => i.id).map((i) => [i.id, i]));
  const wanted = items.filter((i) => i.name === 'symbol' && /-(icon|state)-/.test(i.id || ''));
  const keep = new Set();
  const queue = [...wanted];
  while (queue.length) {
    const it = queue.pop();
    if (keep.has(it.id)) continue;
    keep.add(it.id);
    for (const r of it.txt.matchAll(/(?:url\(#|href="#)([^)"]+)/g)) {
      const d = byId.get(r[1]);
      if (d && !keep.has(d.id)) queue.push(d);
    }
  }
  // Keep the sprite's own order: defs first, then symbols.
  const defs = items.filter((i) => keep.has(i.id) && i.name !== 'symbol').map((i) => i.txt);
  const symbols = items.filter((i) => keep.has(i.id) && i.name === 'symbol').map((i) => i.txt);
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">\n' +
    '<!-- PZ Kit Forge icons for PZ Mod Studio (scripts/kits-sync.cjs): the icon and state symbols of sprite.svg and the defs they use. -->\n' +
    `<defs>\n${defs.join('\n')}\n</defs>\n${symbols.join('\n')}\n</svg>\n`;
  const ids = wanted.map((i) => i.id);
  return { svg, ids };
}

function frameModule(recipe) {
  const src = recipe.runtimeBorder && recipe.runtimeBorder.source;
  if (!src || !/^function\s*\(/.test(src.trim())) return null;
  return (
    '// Generated by scripts/kits-sync.cjs from frame-recipe.json (runtimeBorder). Do not edit.\n' +
    '// tok(name) -> "rgb(r,g,b)"; url(svg) -> CSS url(). Returns { "--frame-<cls>": url, ... }.\n' +
    `export default function frameBorder(tok, url) {\n  return (${src.trim()})();\n}\n`
  );
}

/** The 9-slice entry of the theme's own tab body: its slice and repeat, from "var(--frame-x) 24 / 16px / 2px round". */
function nineSliceOf(recipe, cls) {
  const own = (recipe.nineSlice || []).find((n) => n.selector === `.${cls}-tabbody` && n.borderImage);
  if (!own) return null;
  const m = /^var\((--[a-z0-9-]+)\)\s+([\d.]+(?:\s+fill)?)\s*\/\s*([\d.]+px)(?:\s*\/\s*([\d.]+px|0))?\s*(round|repeat|stretch|space)?/.exec(own.borderImage.trim());
  if (!m) return null;
  const color = /solid\s+(.+)$/.exec(own.border || '');
  return { var: m[1], slice: m[2], width: m[3], outset: m[4] || '0', repeat: m[5] || 'round', color: color ? color[1].trim() : null };
}

/** The app roles (theme/roles.css) a kit draws in its own kit.css: its roles.json, as { covers: [...] }. */
const ROLE_NAMES = ['panel', 'card', 'card-flat', 'row', 'group-head', 'btn', 'btn-primary', 'btn-quiet', 'btn-danger', 'btn-icon', 'chip', 'input', 'select', 'seg', 'tab', 'toggle', 'dialog', 'menu', 'menu-item', 'radial', 'toast', 'tooltip', 'side', 'nav-item', 'bar', 'top', 'page-title', 'heading', 'banner', 'scroll', 'backdrop', 'font-display', 'devices'];
function rolesOf(dir) {
  const p = path.join(dir, 'roles.json');
  if (!fs.existsSync(p)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
    // Either { "covers": [...] } / { "roles": [...] } or { "card": true, "row": false, ... }.
    const list = Array.isArray(raw) ? raw : Array.isArray(raw.covers) ? raw.covers : Array.isArray(raw.roles) ? raw.roles : Object.keys(raw).filter((k) => raw[k] === true || (raw[k] && raw[k].covered === true));
    const covers = list.map((r) => String(r).replace(/^\.?pz-/, '')).filter((r) => ROLE_NAMES.includes(r));
    return { covers: [...new Set(covers)] };
  } catch (e) {
    log(`roles.json in ${dir} did not parse (${e.message}); left out`);
    return null;
  }
}

function main() {
  const { keys, cli } = themeKeys();
  if (!keys.length) {
    log('Forge lists no themes; nothing to do.');
    return;
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pzms-kits-'));
  const themes = [];
  let total = 0;
  try {
    for (const key of keys) {
      const built = builtFolder(key, tmp, cli);
      if (!built) {
        log(`${key}: no kit built and none in out/; skipped`);
        continue;
      }
      const data = JSON.parse(fs.readFileSync(path.join(FORGE, 'themes', `${key}.json`), 'utf8'));
      const recipe = JSON.parse(fs.readFileSync(path.join(built.dir, 'frame-recipe.json'), 'utf8'));
      const dest = path.join(OUT, key);
      fs.rmSync(dest, { recursive: true, force: true });
      fs.mkdirSync(dest, { recursive: true });
      const header = (f) => `/* PZ Kit Forge ${f} for "${key}", synced by scripts/kits-sync.cjs: its data-theme scope renamed data-kit. */\n`;
      const files = {};
      const put = (name, content) => {
        fs.writeFileSync(path.join(dest, name), content);
        files[name] = Buffer.byteLength(content);
        total += files[name];
      };
      put('tokens.css', header('tokens.css') + renameScope(fs.readFileSync(path.join(built.dir, 'tokens.css'), 'utf8')));
      put('kit.css', header('kit.css') + scaleFontSizes(renameScope(fs.readFileSync(path.join(built.dir, 'kit.css'), 'utf8'))));
      const sprite = fs.readFileSync(path.join(built.dir, 'sprite.svg'), 'utf8');
      // The full sprite is not copied: the app only reads icons.svg (its icon and state symbols), and the
      // sprite alone weighed over a megabyte per kit.
      fs.rmSync(path.join(dest, 'sprite.svg'), { force: true });
      const icons = iconSprite(sprite);
      put('icons.svg', icons.svg);
      put('frame-recipe.json', JSON.stringify(recipe, null, 2) + '\n');
      const mod = frameModule(recipe);
      if (mod) put('frame-border.js', mod);
      // Optional pieces: which app roles the kit draws itself, its own backdrop (and a light one for
      // "fewer effects") and a title font. Copied as they are; the app reads their names from the manifest.
      const roles = rolesOf(built.dir);
      if (roles) put('roles.json', JSON.stringify(roles, null, 2) + '\n');
      const copyAs = (re, max = Infinity) => {
        const name = fs.readdirSync(built.dir).find((n) => re.test(n));
        if (!name) return null;
        const buf = fs.readFileSync(path.join(built.dir, name));
        if (buf.length > max) {
          log(`${key}: ${name} is ${(buf.length / 1024).toFixed(0)} KB, over ${(max / 1024).toFixed(0)} KB; left out`);
          return null;
        }
        fs.writeFileSync(path.join(dest, name), buf);
        files[name] = buf.length;
        total += buf.length;
        return name;
      };
      const backdrop = copyAs(/^backdrop\.(webp|jpe?g|png|avif)$/, BACKDROP_MAX_BYTES);
      const backdropLite = copyAs(/^backdrop-lite\.(webp|jpe?g|png|avif)$/, BACKDROP_MAX_BYTES);
      // Its sounds: sounds/<kind>.wav or .ogg, each within its weight.
      const sounds = {};
      const soundDir = path.join(built.dir, 'sounds');
      if (fs.existsSync(soundDir)) {
        const names = fs.readdirSync(soundDir);
        for (const kind of SOUND_KINDS) {
          const name = names.find((n) => n.toLowerCase() === `${soundBase(kind)}.wav` || n.toLowerCase() === `${soundBase(kind)}.ogg`);
          if (!name) continue;
          const buf = fs.readFileSync(path.join(soundDir, name));
          if (buf.length > SOUND_MAX_BYTES) {
            log(`${key}: sounds/${name} is ${(buf.length / 1024).toFixed(0)} KB, over ${SOUND_MAX_BYTES / 1024} KB; left out`);
            continue;
          }
          const rel = `sounds/${name.toLowerCase()}`;
          fs.mkdirSync(path.join(dest, 'sounds'), { recursive: true });
          fs.writeFileSync(path.join(dest, rel), buf);
          files[rel] = buf.length;
          total += buf.length;
          sounds[kind] = rel;
        }
      }
      // Its Hub device frames: devices/<name>.svg or .png (an SVG over a PNG), each within its weight.
      const devices = {};
      const deviceDir = path.join(built.dir, 'devices');
      if (fs.existsSync(deviceDir)) {
        const names = fs.readdirSync(deviceDir);
        for (const dev of DEVICE_NAMES) {
          const name = names.find((n) => n.toLowerCase() === `${dev}.svg`) || names.find((n) => n.toLowerCase() === `${dev}.png`);
          if (!name) continue;
          const buf = fs.readFileSync(path.join(deviceDir, name));
          if (buf.length > DEVICE_MAX_BYTES) {
            log(`${key}: devices/${name} is ${(buf.length / 1024).toFixed(0)} KB, over ${DEVICE_MAX_BYTES / 1024} KB; left out`);
            continue;
          }
          const rel = `devices/${name.toLowerCase()}`;
          fs.mkdirSync(path.join(dest, 'devices'), { recursive: true });
          fs.writeFileSync(path.join(dest, rel), buf);
          files[rel] = buf.length;
          total += buf.length;
          devices[dev] = rel;
        }
      }
      const font = copyAs(/^display\.(woff2|woff|ttf|otf)$/);
      const options = {};
      for (const [name, o] of Object.entries(data.recolour?.options || {})) options[name] = { label: o.label || name, tokens: o.tokens || {} };
      themes.push({
        key,
        name: data.name || key,
        cls: data.cls,
        frame: recipe.root || data.frame,
        colorScheme: data.colorScheme || 'dark',
        accent: data.accent,
        accentValue: (data.tokens || {})[data.accent] || null,
        recolour: data.recolour ? { attr: data.recolour.attr, default: data.recolour.default, options } : null,
        nineSlice: nineSliceOf(recipe, data.cls),
        frameBorder: mod ? 'frame-border.js' : null,
        bakedLayers: recipe.bakedLayers || [],
        icons: icons.ids.filter((id) => id.startsWith(`${key}-icon-`)).map((id) => id.slice(`${key}-icon-`.length)),
        states: icons.ids.filter((id) => id.startsWith(`${key}-state-`)).map((id) => id.slice(`${key}-state-`.length)),
        roles: roles ? roles.covers : [],
        backdrop,
        backdropLite,
        font,
        sounds,
        devices,
        source: built.source,
        files,
      });
      log(`${key}: ${built.source}, ${(Object.values(files).reduce((a, b) => a + b, 0) / 1024).toFixed(0)} KB`);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  // Kits Forge no longer lists go too.
  for (const d of fs.existsSync(OUT) ? fs.readdirSync(OUT, { withFileTypes: true }) : []) {
    if (d.isDirectory() && !themes.some((t) => t.key === d.name)) fs.rmSync(path.join(OUT, d.name), { recursive: true, force: true });
  }
  const ev = engineVersion();
  const commit = ev?.commit ?? git(['rev-parse', 'HEAD']);
  const dirty = git(['status', '--porcelain', '--', 'src', 'themes']);
  const manifest = {
    forge: { commit, dirty: dirty === null ? null : dirty.length > 0, cli },
    themes,
    totalBytes: total,
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  log(`${themes.length} kits, ${(total / 1024 / 1024).toFixed(2)} MB, Forge ${commit ? commit.slice(0, 8) : 'unknown'}${manifest.forge.dirty ? ' (with uncommitted changes)' : ''}`);
  if (total > LIMIT_BYTES) log(`over ${LIMIT_BYTES / 1024 / 1024} MB: consider dropping sprite.svg (the app uses icons.svg)`);
}

main();
