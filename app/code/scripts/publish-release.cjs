//   node scripts/publish-release.cjs [--repo owner/name] [--notes "text"]
// The token is read from the file named by GH_TOKEN_FILE (default ~/.pz-github-token) and the
// signing key from RELEASE_SIGNING_KEY_FILE (default ~/pz-release-signing-key-2026.pem).
// Neither is printed or written anywhere.
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.resolve(__dirname, '..', '..', '..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : fallback; };
const repo = arg('--repo', 'pzmodstudio/PZModStudio');
if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw Error('Invalid repository.');
const { verifyAssets } = require('./public-check.cjs');
const version = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')).version;
const tag = 'v' + version;
const read = (p) => fs.readFileSync(p, 'utf8').trim();
const token = read(process.env.GH_TOKEN_FILE || path.join(os.homedir(), '.pz-github-token'));
const keyPem = fs.readFileSync(process.env.RELEASE_SIGNING_KEY_FILE || path.join(os.homedir(), 'pz-release-signing-key-2026.pem'), 'utf8');

const out = path.join(root, 'dist-local', 'publish');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

// 1. The portable zip: the two exes, the readme and the licence, as the release workflow made it.
const stage = path.join(root, 'dist-local', 'PZ-Mod-Studio-Portable');
fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });
for (const f of ['Project-Zomboid-Mod-Studio.exe', 'pz-mcp-server.exe', 'app/release/README_PORTABLE.txt', 'LICENSE', 'PRIVACY.md', 'THIRD_PARTY.md']) fs.copyFileSync(path.join(root, f), path.join(stage, path.basename(f)));
const audit = require('./notices.cjs')(path.join(stage, 'NOTICES.txt'));
if (audit.missing.length) throw Error('Review missing license files for ' + audit.missing.join(', '));
const zipName = `PZ-Mod-Studio-Portable-${tag}.zip`;
execFileSync('pwsh', ['-NoProfile', '-Command', 'Compress-Archive -Path (Join-Path $env:PZ_STAGE "*") -DestinationPath $env:PZ_ZIP -Force -ErrorAction Stop'], { stdio: 'inherit', env: { ...process.env, PZ_STAGE: stage, PZ_ZIP: path.join(out, zipName) } });
const devAbsent = path.join(root, 'tools', 'devapp', 'absent.py');
if (fs.existsSync(devAbsent)) execFileSync('py', [devAbsent, '--zip', path.join(out, zipName), ...fs.readdirSync(stage).filter((n) => n.endsWith('.exe')).flatMap((n) => ['--exe', path.join(stage, n)])], { cwd: root, stdio: 'inherit', timeout: 300000 });

// 1b. The Linux files of this version (AppImage, .deb, console server), when scripts/build-linux.cjs
// made them in dist-local/linux; --no-linux leaves them out, --linux requires them.
const linuxDir = path.join(root, 'dist-local', 'linux');
const allowedLinux = new Set(['PZ-Mod-Studio-' + tag + '-linux-x86_64.AppImage', 'PZ-Mod-Studio-' + tag + '-linux-amd64.deb', 'pz-mcp-server-' + tag + '-linux-x86_64']);
const linuxFiles = process.argv.includes('--no-linux') || !fs.existsSync(linuxDir) ? [] : fs.readdirSync(linuxDir).filter(n => allowedLinux.has(n));
if (linuxFiles.length && linuxFiles.length !== allowedLinux.size) throw Error('Incomplete Linux release.');
if (process.argv.includes('--linux') && linuxFiles.length < 3) { console.error(`The Linux files of ${tag} are not in ${linuxDir}: run node scripts/build-linux.cjs first.`); process.exit(1); }
for (const n of linuxFiles) fs.copyFileSync(path.join(linuxDir, n), path.join(out, n));
const appImage = linuxFiles.find((n) => n.endsWith('.AppImage'));
const deb = linuxFiles.find((n) => n.endsWith('.deb'));

// 2. The sums and the project's signature of them.
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const sums = fs.readdirSync(out).sort().map((n) => `${sha(path.join(out, n))}  ${n}`).join('\n') + '\n';
fs.writeFileSync(path.join(out, 'SHA256SUMS.txt'), sums);
const key = crypto.createPrivateKey(keyPem);
fs.writeFileSync(path.join(out, 'SHA256SUMS.txt.sig'), crypto.sign(null, fs.readFileSync(path.join(out, 'SHA256SUMS.txt')), key).toString('base64') + '\n');
execFileSync('node', [path.join(__dirname, 'verify-release.cjs'), out], { stdio: 'inherit' });

// 3. The release.
const api = async (method, url, body, headers = {}) => {
  const res = await fetch(url, { method, headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'User-Agent': 'pz-mod-studio-release', ...headers }, body });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch (e) { /* not JSON */ }
  return { status: res.status, json, text };
};
const linuxNote = appImage ? `\n\n**Linux:** \`${appImage}\` (make it executable and run it) or \`${deb}\` (\`sudo apt install ./${deb}\`). The console MCP server for AI agents is in the .deb as \`/usr/bin/pz-mcp-server\`, and on its own as the \`-linux-x86_64\` file.` : '';
const notes = arg('--notes', `**Portable (Windows):** download \`${zipName}\`, extract it anywhere and run \`Project-Zomboid-Mod-Studio.exe\`.\nIt also contains \`pz-mcp-server.exe\` for AI agents (see AGENTS.md).${linuxNote}\n\nCheck a download with \`SHA256SUMS.txt\` and \`SHA256SUMS.txt.sig\` (signed with \`keys/release-signing.pub.pem\`; \`node scripts/verify-release.cjs <folder>\`).`);

(async () => {
  const base = 'https://api.github.com/repos/' + repo;
  const actions = await api('GET', base + '/actions/permissions');
  if (actions.status !== 200 || actions.json.enabled !== false) throw Error('Check Actions settings before release.');
  const branch = await api('GET', base + '/commits/main');
  if (branch.status !== 200) throw Error('Could not verify main.');
  const sha = branch.json.sha;
  const pkg = await api('GET', base + '/contents/app/code/package.json?ref=' + sha);
  if (pkg.status !== 200 || JSON.parse(Buffer.from(pkg.json.content, 'base64').toString()).version !== version) throw Error('Public source version mismatch.');
  for (const doc of ['PRIVACY.md', 'THIRD_PARTY.md', 'LICENSE']) {
    const file = await api('GET', base + '/contents/' + doc + '?ref=' + sha);
    if (file.status !== 200 || !Buffer.from(file.json.content, 'base64').equals(fs.readFileSync(path.join(stage, doc)))) throw Error('Check public ' + doc);
  }
  const current = await api('GET', base + '/releases/tags/' + tag);
  const ref = await api('GET', base + '/git/ref/tags/' + tag);
  if (current.status !== 404 || ref.status !== 404) throw Error('Existing release or tag, or lookup failed. Review manually.');
  const rel = await api('POST', base + '/releases', JSON.stringify({ tag_name: tag, target_commitish: sha, name: 'PZ Mod Studio ' + tag, body: notes, draft: true, prerelease: false }));
  if (rel.status !== 201 || !rel.json.draft) throw Error('Draft creation failed.');
  const expected = [];
  for (const name of fs.readdirSync(out)) {
    const data = fs.readFileSync(path.join(out, name));
    const type = name.endsWith('.zip') ? 'application/zip' : /\.(txt|sig)$/.test(name) ? 'text/plain' : 'application/octet-stream';
    const up = await api('POST', `https://uploads.github.com/repos/${repo}/releases/${rel.json.id}/assets?name=${encodeURIComponent(name)}`, data, { 'Content-Type': type, 'Content-Length': String(data.length) });
    if (up.status !== 201) { console.error('Upload of ' + name + ' failed:', up.status, up.json && up.json.message); process.exit(1); }
    expected.push({ name, size: data.length, hash: crypto.createHash('sha256').update(data).digest('hex') });
    console.log('Uploaded ' + name + ' (' + (data.length / 1048576).toFixed(1) + ' MB)');
  }
  const draftUrl = base + '/releases/' + rel.json.id;
  const draft = await api('GET', draftUrl);
  if (draft.status !== 200 || !draft.json.draft || draft.json.target_commitish !== sha) throw Error('Check draft.');
  verifyAssets(expected, draft.json.assets);
  const result = await api('PATCH', draftUrl, JSON.stringify({ draft: false, make_latest: 'true' }));
  if (result.status !== 200 || result.json.draft) throw Error('Check publication.');
  console.log(`https://github.com/${repo}/releases/tag/${tag}`);
})();
