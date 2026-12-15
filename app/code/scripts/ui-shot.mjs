import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { freePort, startTestServer } from './ui-test/server.mjs';
import { shoot } from './ui-test/shoot.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = resolve(root, '..', '..');

const { values } = parseArgs({
  options: {
    rec: { type: 'string', default: 'demo' },
    kit: { type: 'string', default: 'none' },
    theme: { type: 'string' },
    lang: { type: 'string' },
    module: { type: 'string', multiple: true },
    out: { type: 'string' },
    port: { type: 'string' },
    storage: { type: 'string' },
    video: { type: 'boolean', default: false },
    fresh: { type: 'boolean', default: false },
    view: { type: 'string' },
    online: { type: 'boolean', default: false },
    width: { type: 'string', default: '1440' },
    height: { type: 'string', default: '900' },
    settle: { type: 'string', default: '1500' },
    timeout: { type: 'string', default: '90000' },
    help: { type: 'boolean', default: false },
  },
});

if (values.help) {
  console.log('npm run ui:shot -- --rec <name> --kit <survival|lab|country|military|occult|none>[,...] --module <browse|monitor|diagnostics|key:Control+8>[,...] --out <dir> [--port n] [--video] [--fresh] [--view simple|complete] [--online] [--theme survival|classic] [--storage file.json] [--lang es] [--width 1440 --height 900] [--settle ms]');
  process.exit(0);
}

const list = (v) => (v ?? []).flatMap((x) => x.split(',')).map((x) => x.trim()).filter(Boolean);
const modules = list(values.module).length ? list(values.module) : ['hub'];
const kits = list([values.kit]);
const out = resolve(values.out ?? join(repo, 'private', 'ui-shots', new Date().toISOString().replace(/[:.]/g, '-')));
const start = async (tries = 5) => {
  const port = values.port ? Number(values.port) : await freePort();
  try {
    return await startTestServer({ root, port });
  } catch (e) {
    if (values.port || tries <= 1 || !/EADDRINUSE|already in use/i.test(String(e?.message ?? e))) throw e;
    return start(tries - 1);
  }
};

const recLanguage = () => {
  const file = [join(repo, 'private', 'test-recordings', `${values.rec}.json`), join(root, 'scripts', 'ui-test', 'fixtures', `${values.rec}.json`)].find(existsSync);
  try {
    return file ? JSON.parse(readFileSync(file, 'utf8')).language ?? null : null;
  } catch {
    return null;
  }
};
const language = values.lang ?? recLanguage();

const server = await start();
let failed = false;
try {
  for (const kit of kits) {
    const report = await shoot({
      url: server.url,
      rec: values.rec,
      kit,
      theme: values.theme,
      language,
      fresh: values.fresh,
      view: values.view,
      online: values.online,
      modules,
      out,
      video: values.video,
      width: Number(values.width),
      height: Number(values.height),
      settleMs: Number(values.settle),
      timeoutMs: Number(values.timeout),
      storage: values.storage ? JSON.parse(readFileSync(resolve(values.storage), 'utf8')) : undefined,
    });
    for (const s of report.shots) console.log(s);
    if (report.video) console.log(report.video.file ?? report.video.frames);
    if (report.missing.length) console.log(`[${kit}] no recording for: ${report.missing.join(', ')}`);
    if (report.errors.length) console.log(`[${kit}] page errors: ${report.errors.length} (see report-*.json)`);
  }
} catch (e) {
  failed = true;
  console.error(e?.message ?? e);
} finally {
  await server.close();
}
process.exit(failed ? 1 : 0);
