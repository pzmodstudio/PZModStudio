import { mockConvertFileSrc, mockIPC, mockWindows } from '@tauri-apps/api/mocks';
import { loadRecording, makeAnswerer, recordingName, ReplayState, withEventReplay } from './replay';

type Internals = { invoke: (cmd: string, args?: unknown, options?: unknown) => Promise<unknown> };

const install = () => {
  const name = recordingName(window.location.search);
  const ready = loadRecording(name);
  const state: ReplayState = { name, ready, missing: [], answered: 0 };
  mockWindows('main');
  mockConvertFileSrc('windows');
  mockIPC(makeAnswerer(ready, state), { shouldMockEvents: true });
  const internals = (window as unknown as { __TAURI_INTERNALS__: Internals }).__TAURI_INTERNALS__;
  internals.invoke = withEventReplay(internals.invoke.bind(internals), ready);
  (window as unknown as { __pzTestMode: ReplayState }).__pzTestMode = state;
  document.documentElement.setAttribute('data-test-mode', name);
};

if (!('__TAURI_INTERNALS__' in window)) install();
