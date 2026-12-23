const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function notices(target) {
  const code = path.resolve(__dirname, '..');
  const texts = new Map();
  const inventory = [];
  const missing = [];
  function add(name, license, dir, pkg) {
    const ids = [];
    let sources = fs.readdirSync(dir).sort().filter(file => /^(?:licen[sc]e|copying|notice|thirdpartynotice|copyright|unlicense)/i.test(file)).map(file => path.join(dir, file)).filter(file => fs.lstatSync(file).isFile());
    if (!sources.length && pkg) {
      const vcs = path.join(dir, '.cargo_vcs_info.json');
      const rev = fs.existsSync(vcs) && JSON.parse(fs.readFileSync(vcs, 'utf8')).git.sha1;
      if (rev && /^[0-9a-f]{40}$/.test(rev)) {
        const pinned = path.join(__dirname, 'licenses', rev);
        if (fs.existsSync(pinned)) sources = fs.readdirSync(pinned).sort().map(file => path.join(pinned, file));
      }
      if (!sources.length && license === 'MPL-2.0') sources = [path.resolve(code, '../../LICENSE')];
      if (!sources.length && ['crc-catalog', 'lzma-rust'].includes(pkg.name) && license.split(' OR ').includes('Apache-2.0')) {
        sources = [path.join(code, 'node_modules/@tauri-apps/api/LICENSE_APACHE-2.0')];
        license = 'Apache-2.0';
      }
    }
    for (const source of sources) {
      if (!fs.lstatSync(source).isFile()) continue;
      const body = fs.readFileSync(source, 'utf8').trim();
      if (!body) continue;
      if (!texts.has(body)) texts.set(body, texts.size + 1);
      ids.push(texts.get(body));
    }
    if (!ids.length) missing.push(name);
    inventory.push([name, license || 'See upstream', ...(pkg ? [pkg.authors.join(', '), 'https://crates.io/crates/' + pkg.name + '/' + pkg.version] : []), ...ids].join(' | '));
  }
  const modules = JSON.parse(fs.readFileSync(path.join(code, 'package-lock.json'), 'utf8')).packages;
  for (const [dir, pkg] of Object.entries(modules)) {
    if (!dir || pkg.dev) continue;
    add('npm ' + dir.split('node_modules/').pop() + '@' + pkg.version, pkg.license, path.join(code, dir));
  }
  const meta = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--offline', '--locked', '--filter-platform', 'x86_64-pc-windows-msvc'], {
    cwd: path.join(code, 'src-tauri'), encoding: 'utf8', maxBuffer: 64000000
  }));
  for (const pkg of meta.packages) {
    if (!pkg.source) continue;
    add('Cargo ' + pkg.name + '@' + pkg.version, pkg.license, path.dirname(pkg.manifest_path), pkg);
  }
  fs.writeFileSync(target, [inventory.sort().join('\n'), ...Array.from(texts, ([body, id]) => '[' + id + ']\n' + body)].join('\n\n'));
  return { packages: inventory.length, missing };
}

module.exports = notices;
