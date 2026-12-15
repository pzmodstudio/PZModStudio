import { createServer as createNetServer } from 'node:net';
import { join } from 'node:path';

export const PORT_FIRST = 1430;
export const PORT_LAST = 1449;

const isFree = (port) =>
  new Promise((resolve) => {
    const s = createNetServer();
    s.unref();
    s.once('error', () => resolve(false));
    s.listen(port, '127.0.0.1', () => s.close(() => resolve(true)));
  });

export const freePort = async () => {
  for (let port = PORT_FIRST; port <= PORT_LAST; port++) if (await isFree(port)) return port;
  throw new Error(`no free port in ${PORT_FIRST}-${PORT_LAST}: too many test runs at once`);
};

export const startTestServer = async ({ root, port }) => {
  if (port < PORT_FIRST || port > PORT_LAST) throw new Error(`Studio's test runs use ports ${PORT_FIRST}-${PORT_LAST}`);
  process.env.PZ_UI_TEST = '1';
  delete process.env.VITE_UI_RECORD;
  const { createServer } = await import('vite');
  const server = await createServer({
    root,
    configFile: join(root, 'vite.config.ts'),
    cacheDir: join(root, 'node_modules', '.vite-ui', String(port)),
    logLevel: 'warn',
    clearScreen: false,
    server: { port, strictPort: true, host: '127.0.0.1', hmr: false, watch: null },
  });
  await server.listen();
  return { url: `http://127.0.0.1:${port}/`, close: () => server.close() };
};
