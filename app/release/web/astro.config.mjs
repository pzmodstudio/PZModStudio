import { defineConfig } from 'astro/config';

export default defineConfig({
  site: process.env.WEB_SITE || 'https://pzmodstudio.github.io',
  base: process.env.WEB_BASE || '/',
  output: 'static',
  outDir: process.env.WEB_PAGES === '1' ? './dist-pages' : './dist',
  trailingSlash: 'ignore',
  build: { format: 'directory', inlineStylesheets: 'auto' },
  i18n: { locales: ['en', 'es', 'pt-BR', 'fr', 'de', 'ru', 'zh-CN'], defaultLocale: 'en', routing: { prefixDefaultLocale: false } },
  devToolbar: { enabled: false }
});
