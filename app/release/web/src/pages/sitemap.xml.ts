import type { APIRoute } from 'astro';
import { abs, routes } from '../lib/pages';

export const GET: APIRoute = ({ site }) => {
  const urls = routes().flatMap(({ path, langs }) => langs.map((lang) => {
    const alt = langs.length > 1
      ? langs.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${abs(l, path, site!)}"/>`).join('') +
        `<xhtml:link rel="alternate" hreflang="x-default" href="${abs('en', path, site!)}"/>`
      : '';
    return `<url><loc>${abs(lang, path, site!)}</loc>${alt}</url>`;
  }));
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml' } });
};
