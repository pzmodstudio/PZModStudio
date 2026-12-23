import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL(process.env.WEB_PAGES === '1' ? '../dist-pages/' : '../dist/', import.meta.url));
const prefix = (process.env.WEB_BASE || '/').replace(/\/$/, '');
const locales = ['en', 'es', 'pt-BR', 'fr', 'de', 'ru', 'zh-CN'];
const catalog = (lang) => JSON.parse(fs.readFileSync(new URL(`../src/i18n/${lang}.json`, import.meta.url), 'utf8'));
const reference = catalog('en');
for (const lang of locales) {
  const strings = catalog(lang);
  assert.deepEqual(Object.keys(strings).filter((k) => k !== '_complete').sort(), Object.keys(reference).filter((k) => k !== '_complete').sort(), lang);
  assert.deepEqual(Object.keys(strings.modules).sort(), Object.keys(reference.modules).sort(), lang);
  for (const [version, notes] of Object.entries(reference.notes)) {
    assert.equal(strings.notes[version]?.length, notes.length, lang + ' ' + version);
    assert(strings.notes[version].every((s) => s.trim()), lang + ' ' + version);
  }
  assert.equal(strings.privacy.length, reference.privacy.length, lang);
  assert.equal(strings['faq.items'].length, reference['faq.items'].length, lang);
  assert.equal(strings['dfaq.items'].length, reference['dfaq.items'].length, lang);
}
const pages = new Map();
const links = new Set();
const external = new Set();
for (const file of fs.readdirSync(root, { recursive: true })) {
  if (!/\.(html|css)$/.test(file)) continue;
  const body = fs.readFileSync(path.join(root, file), 'utf8');
  const route = prefix + '/' + file.replaceAll('\\', '/').replace(/index\.html$/, '');
  if (file.endsWith('.html')) {
    if (process.env.WEB_PAGES === '1') {
      const canonical = body.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
      if (file !== '404.html') assert.equal(canonical, 'https://pzmodstudio.github.io' + route);
      for (const [, url] of body.matchAll(/<meta property="og:(?:image|url)" content="([^"]+)"/g)) {
        assert(url.startsWith('https://pzmodstudio.github.io' + prefix + '/'), url);
      }
    }
    const lang = body.match(/<html lang="([^"]+)"/)?.[1];
    assert(locales.includes(lang), route);
    const markup = body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
    assert(!/▁|NAME OF TRANSLATORS|\{(?:v|url|total|release|date|n|link|itch)\}/.test(markup), route);
    pages.set(route, new Set([...body.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
    if (!file.endsWith('404.html')) {
      const relative = route.slice(prefix.length + (lang === 'en' ? 0 : lang.length + 1));
      for (const l of locales) {
        const target = prefix + (l === 'en' ? '' : '/' + l) + relative;
        assert(body.includes('href="' + target + '" hreflang="' + l + '"'), route + ' → ' + target);
      }
    }
  }
  for (const [, value] of body.matchAll(/(?:\s(?:href|src|poster)="|url\(["']?)([^"')\s]+)/g)) {
    if (value.startsWith('data:')) continue;
    const u = new URL(value, 'https://local.invalid' + route);
    if (u.host !== 'local.invalid') {
      assert.equal(u.protocol, 'https:', value);
      external.add(u.href);
    } else links.add(u.pathname + u.hash);
  }
}
for (const link of links) {
  const [route, id] = link.split('#');
  assert(route.startsWith(prefix + '/'), link);
  if (route.endsWith('/') || id) assert(pages.has(route), link);
  else assert(fs.statSync(path.join(root, route.slice(prefix.length))).isFile(), link);
  if (id) assert(pages.get(route).has(id), link);
}
const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const listed = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname));
assert.deepEqual(listed, new Set([...pages.keys()].filter((route) => !route.endsWith('404.html'))));
console.log(pages.size + ' pages, ' + links.size + ' local targets verified.');

