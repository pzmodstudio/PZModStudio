const fs = require('node:fs');
const path = require('node:path');

function checkPublic(root, names) {
  const blocked = /(^|\/)(?:\.github\/workflows|\.git|private|app-data|token\.txt|secrets\.json|\.env(?:\..*)?|app\/engine|tools\/devapp)(?:\/|$)|\.(?:p12|pfx|key|exe|dll|class|jar|zip|acf|vdf)$/i;
  const secret = /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|gh[pousr]_\w{36,}|github_pat_\w{70,}|AKIA[A-Z0-9]{16}/;
  const errors = [];
  for (const file of names) {
    const rel = file.replaceAll('\\', '/');
    if (blocked.test(rel) || rel.split('/').includes('..') || path.isAbsolute(rel) || rel.includes(':')) {
      errors.push(rel);
      continue;
    }
    let p = root;
    for (const part of rel.split('/')) {
      p = path.join(p, part);
      if (fs.lstatSync(p).isSymbolicLink()) throw Error('Linked public path: ' + rel);
    }
    if (!fs.statSync(p).isFile()) throw Error('Not a regular file: ' + rel);
    if (/\.(?:md|txt|js|ts|tsx|mts|cjs|mjs|lua|json|toml|pem|rs|html|yml|yaml|ini|cfg)$/i.test(rel)) {
      const body = fs.readFileSync(p, 'utf8');
      if (secret.test(body) || (/^app\/release\/(site\/index.html|web\/src\/i18n\/.*\.json)$/.test(rel) && /\bMIT\b/.test(body))) errors.push(rel);
    }
  }
  if (errors.length) throw Error('Review before publishing: ' + errors.join(', '));
}

function verifyAssets(files, assets) {
  if (assets.length !== files.length || files.some(f => !assets.some(a =>
    a.name === f.name && a.state === 'uploaded' && a.size === f.size && a.digest === 'sha256:' + f.hash
  ))) throw Error('Release files do not match the signed build.');
}

module.exports = { checkPublic, verifyAssets };
