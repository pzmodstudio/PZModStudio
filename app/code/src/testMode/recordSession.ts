import { invoke } from '@tauri-apps/api/core';
import { createRecorder, SAVE_COMMAND } from './recorder';

const name = String(import.meta.env.VITE_UI_RECORD ?? 'session');

export const session = createRecorder(name, (target, json) => invoke<string>(SAVE_COMMAND, { name: target, json }));

(window as unknown as { __pzRecorder: unknown }).__pzRecorder = session.recorder;
session.autosave();
console.info(`[recorder] backend calls go to private/test-recordings/${name}.json`);
