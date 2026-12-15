# Website (`app/release/web/`)

The new public site: Astro 7 (MIT), static output, zero framework JS. It replaces `app/release/site/` later;
until the switch the old site and its publishing (`build-site.cjs`, `sync-public.cjs`, `publish-release.cjs`,
`pages.yml`) stay as they are. Design rules: `docs/SITE-DESIGN.md` (same identity).

## Run and build
- `npm run web:dev` (root) or `npm run dev` in `app/release/web/`: dev server on http://127.0.0.1:4321
  (`.claude/launch.json` entry `web`).
- `npm run web:build`: plain static files in `app/release/web/dist/`, ready for any static host
  (Cloudflare Pages later). `npm run preview` there serves `dist/`.
- `WEB_BASE=/PZModStudio/` builds for a sub-path; `WEB_SITE` sets the absolute origin for canonical/OG links.
- First time: `npm install` in `app/release/web/` (its own `package.json`; the app's stays untouched).
- `scripts/run.mjs` runs the asset sync, then Astro with its telemetry off.

## Where things live
- Texts: one file per language, `src/i18n/en.json` (all copy) and `src/i18n/es.json`. A missing key falls back
  to English. A language with `"_complete": false` gets `noindex` and no hreflang; set it to `true` when done.
  New languages: add the file and the code in `src/lib/i18n.ts` (`LOCALES`) and `astro.config.mjs`, then
  `src/pages/<code>/` pages that render the shared components.
- Data read at build time from the old site, so there is one source: `app/release/site/releases.json` and
  `release-notes.json` (what's new, `/changelog/`), `modules.js` (the twelve screens, `/screens/<id>/`).
- `/download/` (EN + ES): the latest version and date from those files. Size and SHA-256 come from an optional
  `assets` object on a release in `releases.json` (`{ "win" | "appimage" | "deb": { size, sha256, url } }`);
  without it the page says where to find them, and with JS on it fills them from GitHub's API (`digest`).
  Every claim on it (folders, network, updates) was checked in `app/code/src-tauri`; re-check when those change.
- SEO: title/description per page from i18n, canonical, hreflang only between complete languages that have the
  page (`langs` prop on `Base`), Open Graph/Twitter, JSON-LD on home and download, `sitemap.xml` and
  `robots.txt` from `src/lib/pages.ts`, `404.html` (noindex, both languages).
- Images: copied from `app/release/site/img/` into `public/img/` on every run (git-ignored);
  files in `app/release/web/media/` override them (a lighter `app-tour.mp4`).
- Fonts: self-hosted from npm `@fontsource` (OFL): Barlow Condensed 800, IBM Plex Sans 400, JetBrains Mono 500.
  Licences are copied to `/fonts/`. Bold weights are synthesized to keep fonts at about 67 KB.
- Layout `src/layouts/Base.astro`; sections in `src/components/`; styles in `src/styles/`;
  the only script `src/scripts/site.ts` (video play/pause, OS detection, release asset links; about 1 KB gz).

## Rules
- The page works with JS off: links go to the release page; videos show their poster.
- Videos start after `load`, only on screen, never under reduced motion, Save-Data or at 520 px or less,
  and each has a Play/Pause button. Reveals use CSS `animation-timeline: view()` and stop under reduced motion.
- Links are plain https (never `steam://`). Never name other mods or managers in the copy.
- Budget: JS 50 KB gz or less, CSS 40 KB or less, fonts 90 KB or less, each video 1.5 MB or less.
  Check 1366 and 375 px.
