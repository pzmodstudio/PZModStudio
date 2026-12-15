import { listen as realListen, once as realOnce } from '@tauri-apps/api/event';
import { session } from './recordSession';

export * from '@tauri-apps/api/event';
export const listen = session.wrapListen(realListen);
export const once = session.wrapListen(realOnce);
