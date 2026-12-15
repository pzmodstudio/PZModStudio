import { DEV_EVENT, DEV_KEY, devActive, readDevChoice } from '../utils/devMode';
import { UI_MODE_EVENT, readUiMode } from '../utils/uiMode';
import { anyOf, onWindowEvent, useLive } from './useLive';

/** The Dev sub-switch of Complete (column / bar menu): kept here, announced with this event when switched. */
export const DEVELOPER_KEY = DEV_KEY;
export const DEVELOPER_EVENT = DEV_EVENT;

/** Whether the developer features are on now: Dev chosen and the view in Complete (Simple hides them). */
export const readDeveloper = (): boolean => devActive(readUiMode(), readDevChoice());

const subscribeDeveloper = anyOf(onWindowEvent(DEV_EVENT), onWindowEvent(UI_MODE_EVENT));

/** Whether the developer features are on, followed while the screen or panel is open. */
export const useDeveloper = (): boolean => useLive(subscribeDeveloper, readDeveloper);

/** The Dev choice itself (also while in Simple, where the switch is hidden). */
export const useDevChoice = (): boolean => useLive(subscribeDeveloper, readDevChoice);
