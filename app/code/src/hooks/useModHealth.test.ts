import { afterEach, expect, it, vi } from 'vitest';
import { useModHealth } from './useModHealth';

const { check, scripts, inputs } = vi.hoisted(() => ({
  check: vi.fn(async () => ({ report: { issues: [], incomplete: ['api'] }, catalog: { mods: [] } })),
  scripts: vi.fn(),
  inputs: vi.fn(),
}));

vi.mock('../services/tauri', () => ({ TauriService: { recordDiagnostic: vi.fn(async () => null), getModHealth: check, scriptConflicts: scripts, healthInputs: inputs }, reportBackendError: vi.fn() }));
vi.mock('../services/changes', () => ({ useChangeRevision: () => 0 }));
vi.mock('../services/gameOpen', () => ({ watchGameOpen: vi.fn() }));
vi.mock('react', () => ({
  useEffect: vi.fn(),
  useRef: (current: unknown) => ({ current }),
  useCallback: (fn: unknown) => fn,
  useMemo: (fn: () => unknown) => fn(),
  useState: (value: unknown) => [value, vi.fn()],
}));

function useSetup() {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
  inputs.mockResolvedValue({});
  scripts.mockResolvedValue([]);
  return useModHealth({ is_valid: true } as Parameters<typeof useModHealth>[0], [{ enabled: true, mod_id: 'A' }] as Parameters<typeof useModHealth>[1]);
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('never starts the scheduled repeat while a long script scan is still reading', async () => {
  const { recheck } = useSetup();
  scripts.mockImplementationOnce(() => new Promise((resolve) => setTimeout(() => resolve([]), 20000)));
  const done = recheck();
  await vi.advanceTimersByTimeAsync(19000);
  expect(check).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1100);
  await done;
  expect(check).toHaveBeenCalledTimes(2);
});

it('skips the obsolete full read when a new request supersedes slow input collection', async () => {
  const { recheck } = useSetup();
  inputs.mockImplementationOnce(() => new Promise((resolve) => setTimeout(() => resolve({}), 800)));
  const old = recheck();
  await recheck();
  await vi.advanceTimersByTimeAsync(1000);
  await old;
  expect(check).toHaveBeenCalledTimes(1);
  expect(scripts).toHaveBeenCalledTimes(1);
});
