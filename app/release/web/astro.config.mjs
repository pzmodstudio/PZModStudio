import { defineConfig } from 'astro/config';

export default defineConfig({
  site: process.env.WEB_SITE || 'https://pzmodstudio.github.io',
  base: process.env.WEB_BASE || '/',
  output: 'static',
  trailingSlash: 'ignore',
  build: { format: 'directory', inlineStylesheets: 'auto' },
  i18n: { locales: ['en', 'es'], defaultLocale: 'en', routing: { prefixDefaultLocale: false } },
  devToolbar: { enabled: false }
});
