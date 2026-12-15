import { invoke as realInvoke } from '@tauri-apps/api/core';
import { session } from './recordSession';

export * from '@tauri-apps/api/core';
export const invoke = session.wrapInvoke(realInvoke);
