import { currentEnv } from './appearance';
import { resolveText } from './text';
import { useAppearance } from './useAppearance';

/** What the readability guards need: the theme, its body text colour as set, and whether blur is off. */
export function useLookEnv() {
  const [look] = useAppearance();
  return { theme: look.theme, body: resolveText(look.theme, look.text).body, reduced: look.reduceEffects || currentEnv().reducedTransparency };
}
