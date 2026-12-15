import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = path.resolve(web, '..', 'site');
const pub = path.join(web, 'public');

fs.rmSync(path.join(pub, 'img'), { recursive: true, force: true });
fs.cpSync(path.join(site, 'img'), path.join(pub, 'img'), { recursive: true });
fs.cpSync(path.join(web, 'media'), path.join(pub, 'img'), { recursive: true });

const fonts = path.join(pub, 'fonts');
fs.mkdirSync(fonts, { recursive: true });
for (const [pkg, name] of [['@fontsource/barlow-condensed', 'barlow-condensed'], ['@fontsource/ibm-plex-sans', 'ibm-plex-sans'], ['@fontsource/jetbrains-mono', 'jetbrains-mono']]) {
  const lic = path.join(web, 'node_modules', pkg, 'LICENSE');
  if (fs.existsSync(lic)) fs.copyFileSync(lic, path.join(fonts, `OFL-${name}.txt`));
}
console.log('web assets ready from', path.relative(web, site));
