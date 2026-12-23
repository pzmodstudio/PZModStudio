// Mirrors the app (without the private notes, binaries and workflows) into the public repo's
// working folder, commits it on main, puts app/release/site/ on the gh-pages branch, and pushes both.
//   node scripts/sync-public.cjs "commit message" [--no-push]
// The public folder is PUBLIC_REPO_DIR (default publish-repo/ inside the project, ignored by git); its git login is
// the one Git Credential Manager already holds. Nothing here reads a token.
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.resolve(__dirname, '..', '..', '..');
const dest = process.env.PUBLIC_REPO_DIR || path.join(root, 'publish-repo');
const message = process.argv[2] || 'Update';
const push = !process.argv.includes('--no-push');
const run = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();

// What stays out: the maintainer's own notes (listed in private/sync-private.json, a folder that is
// never mirrored), the exes (they are Release files), the workflows (no Actions here).
const EXCLUDE = /^(private\/|publish-repo\/|work\/|app\/engine\/|app\/code\/public\/kits\/|tools\/devapp\/|\.github\/(?!ISSUE_TEMPLATE\/)|dist-local\/)|\.exe$|\.exe\.old|\.old-/;
const privateList = path.join(root, 'private', 'sync-private.json');
if (!fs.existsSync(privateList)) throw new Error('private/sync-private.json is missing: without it private notes would be mirrored. Not syncing.');
const PRIVATE = JSON.parse(fs.readFileSync(privateList, 'utf8')).exclude.map((p) => new RegExp(p));
const isPrivate = (f) => EXCLUDE.test(f) || PRIVATE.some((re) => re.test(f));

// The Studio's knowledge (built into the app) is checked and index.json rebuilt from the registries,
// so a sync never ships a stale or malformed index.
const node = (...args) => execFileSync('node', args, { cwd: root, stdio: 'inherit' });
node(path.join(__dirname, 'community-index.js'), 'build');
const rules = JSON.parse(fs.readFileSync(path.join(root, 'app', 'release', 'community', 'rules.json'), 'utf8'));
for (const x of rules.load_after || []) if (!x.mod_id || !x.after || x.mod_id === x.after) throw new Error('bad load_after rule ' + JSON.stringify(x));
for (const x of rules.incompatible || []) if (!x.a || !x.b || x.a === x.b) throw new Error('bad incompatible pair ' + JSON.stringify(x));
console.log('rules.json ok');

node(path.join(__dirname, 'build-site.cjs'));

const files = run(root, 'ls-files', '-z', '-co', '--exclude-standard').split('\0').filter((f) => f && !isPrivate(f) && fs.existsSync(path.join(root, f)));
require('./public-check.cjs').checkPublic(root, files);
if (files.some((f) => f.startsWith('tools/devapp/'))) throw new Error('tools/devapp is in the public file list: not syncing.');
if (fs.existsSync(path.join(root, 'tools', 'devapp', 'absent.py'))) execFileSync('py', [path.join(root, 'tools', 'devapp', 'absent.py')], { cwd: root, stdio: 'inherit' });

// The maintainer's own data never goes public: his Windows user name and his own folders (the
// Zomboid folder when it lives outside his home, the folder the project sits in, Steam's), read
// from this PC so this file names none of them, plus any `personal` regexes in the private list.
// A file that must carry a match on purpose goes in ALLOW (or `personal_allow` in the private list).
const ALLOW = [/^app\/code\/scripts\/sync-public\.cjs$/];
const privateConf = JSON.parse(fs.readFileSync(privateList, 'utf8'));
const allowed = (f) => ALLOW.some((re) => re.test(f)) || (privateConf.personal_allow || []).some((p) => new RegExp(p).test(f));
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const asPath = (p) => esc(p.replace(/[\\/]+$/, '')).replace(/\\\\|\//g, '[\\\\/]+') + '(?![\\w])';
const personal = [];
const user = os.userInfo().username;
if (user && user.length >= 3) personal.push(esc(user));
const ownFolders = [];
try { const z = fs.realpathSync(path.join(os.homedir(), 'Zomboid')); if (!z.toLowerCase().startsWith(os.homedir().toLowerCase())) ownFolders.push(z); } catch (e) { /* no Zomboid folder */ }
ownFolders.push(path.dirname(root));
if (process.platform === 'win32') {
  try {
    const out = execFileSync('reg', ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const m = out.match(/SteamPath\s+REG_SZ\s+(.+)/);
    if (m) ownFolders.push(m[1].trim());
  } catch (e) { /* no Steam */ }
}
for (const f of ownFolders) if (f.replace(/[\\/]+$/, '').length > 3 && !/^[a-z]:[\\/]+(program files( \(x86\))?|users)$/i.test(f.replace(/[\\/]+$/, ''))) personal.push(asPath(f));
for (const p of privateConf.personal || []) personal.push(p);
const ownData = new RegExp(personal.join('|'), 'i');
const leaks = [];
for (const f of files) {
  if (allowed(f)) continue;
  const b = fs.readFileSync(path.join(root, f));
  if (b.length > 20 * 1024 * 1024 || b.includes(0)) continue;
  const m = b.toString('utf8').match(ownData);
  if (m) leaks.push(f + '  (' + m[0] + ')');
}
if (leaks.length) {
  console.error('Not syncing: these files carry the maintainer\'s own user name or folders:\n  ' + leaks.join('\n  '));
  console.error('Replace them with neutral data, or add the file to ALLOW in scripts/sync-public.cjs (or personal_allow in private/sync-private.json).');
  process.exit(1);
}
console.log('own data: none in ' + files.length + ' files');

const keep = new Set(files);

// Remove what the public copy has and the project no longer ships.
const walk = (dir, rel = '') => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  if (e.name === '.git') return [];
  const r = rel ? rel + '/' + e.name : e.name;
  return e.isDirectory() ? walk(path.join(dir, e.name), r) : [r];
});
for (const f of walk(dest)) if (!keep.has(f)) fs.rmSync(path.join(dest, f));
for (const f of files) { fs.mkdirSync(path.dirname(path.join(dest, f)), { recursive: true }); fs.copyFileSync(path.join(root, f), path.join(dest, f)); }
run(dest, 'add', '-A');
if (run(dest, 'status', '--porcelain')) { run(dest, 'commit', '-q', '-m', message); console.log('main: committed "' + message + '"'); } else console.log('main: nothing changed');

// gh-pages: a commit whose tree is app/release/site/ alone, built with plumbing so no branch switch is needed.
const tmpIndex = path.join(os.tmpdir(), 'pz-pages-index');
fs.rmSync(tmpIndex, { force: true });
const env = { ...process.env, GIT_INDEX_FILE: tmpIndex, GIT_WORK_TREE: path.join(dest, 'app', 'release', 'site') };
fs.writeFileSync(path.join(dest, 'app', 'release', 'site', '.nojekyll'), '');
execFileSync('git', ['add', '-A', '-f', '.'], { cwd: path.join(dest, 'app', 'release', 'site'), env: { ...env, GIT_DIR: path.join(dest, '.git') } });
const tree = execFileSync('git', ['write-tree'], { cwd: path.join(dest, 'app', 'release', 'site'), env: { ...env, GIT_DIR: path.join(dest, '.git') }, encoding: 'utf8' }).trim();
fs.rmSync(path.join(dest, 'app', 'release', 'site', '.nojekyll'));
let parent = null;
try { parent = run(dest, 'rev-parse', '--verify', '-q', 'refs/heads/gh-pages'); } catch (e) { parent = null; }
const prevTree = parent ? run(dest, 'rev-parse', parent + '^{tree}') : null;
if (tree !== prevTree) {
  const commit = run(dest, 'commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', 'Site: ' + message);
  run(dest, 'update-ref', 'refs/heads/gh-pages', commit);
  console.log('gh-pages: updated');
} else console.log('gh-pages: nothing changed');

if (push) { run(dest, 'push', 'origin', 'main', 'gh-pages'); console.log('pushed main and gh-pages'); }
