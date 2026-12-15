import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { scanDefaults } from './defaults.mjs';

const SHIMS = { '@tauri-apps/api/core': 'shimCore.ts', '@tauri-apps/api/event': 'shimEvent.ts' };
const NAME = /^(?!\.)(?!(con|prn|aux|nul|com\d|lpt\d)(\.|$))[A-Za-z0-9._-]{0,79}[A-Za-z0-9_-]$/i;
const KIT_JS = /^\/kits\/[\w-]+\/[\w.-]+\.js$/;

export const recordingPaths = (root, name) => [
  join(root, 'private', 'test-recordings', `${name}.json`),
  join(root, 'scripts', 'ui-test', 'fixtures', `${name}.json`),
];

const sendJson = (res, status, body) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
};

export const uiTestPlugin = () => {
  const replay = process.env.PZ_UI_TEST === '1';
  const record = !replay && !!process.env.VITE_UI_RECORD;
  let root = process.cwd();
  let defaults = null;
  return {
    name: 'pz-ui-test',
    apply: 'serve',
    enforce: 'pre',
    configResolved(config) {
      root = config.root;
    },
    resolveId(id, importer) {
      if (!record || !(id in SHIMS) || !importer) return null;
      const from = importer.replace(/\\/g, '/');
      if (from.includes('/src/testMode/') || from.includes('/node_modules/')) return null;
      return resolve(root, 'src', 'testMode', SHIMS[id]);
    },
    transformIndexHtml() {
      if (!replay) return [];
      return [{ tag: 'script', attrs: { type: 'module', src: '/src/testMode/boot.ts' }, injectTo: 'head-prepend' }];
    },
    configureServer(server) {
      if (!replay) return;
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0];
        const kitJs = KIT_JS.test(url) && join(root, 'public', url);
        if (kitJs && existsSync(kitJs)) {
          res.setHeader('Content-Type', 'text/javascript');
          return res.end(readFileSync(kitJs));
        }
        if (url === '/__ui-test/defaults') {
          defaults ??= scanDefaults(join(root, 'src'));
          return sendJson(res, 200, defaults);
        }
        const m = /^\/__ui-test\/rec\/([^/]+)$/.exec(url);
        if (!m) return next();
        let name;
        try { name = decodeURIComponent(m[1]); } catch { return sendJson(res, 400, 'null'); }
        if (!NAME.test(name) || name.startsWith('.')) return sendJson(res, 400, 'null');
        const file = recordingPaths(root, name).find((p) => existsSync(p));
        if (!file) return sendJson(res, 404, 'null');
        return sendJson(res, 200, readFileSync(file, 'utf8'));
      });
    },
  };
};
