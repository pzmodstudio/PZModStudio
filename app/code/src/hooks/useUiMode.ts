import { UI_MODE_EVENT, UiMode, readUiMode, setUiMode } from '../utils/uiMode';
import { onWindowEvent, useLive } from './useLive';

const subscribeUiMode = onWindowEvent(UI_MODE_EVENT);

/** The Simple / Complete mode, kept in step across every screen that reads it (also one opened in between). */
export function useUiMode(): [UiMode, (mode: UiMode) => void] {
  return [useLive(subscribeUiMode, readUiMode), setUiMode];
}
