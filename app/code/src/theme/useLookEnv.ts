import { currentEnv, textThemeOf } from './appearance';
import { resolveText } from './text';
import { useAppearance } from './useAppearance';

/** What the readability guards need: the theme, its body text colour as set, and whether blur is off. */
export function useLookEnv() {
  const [look] = useAppearance();
  return { theme: look.theme, size: look.text.size, body: resolveText(textThemeOf(look), look.text).body, reduced: look.reduceEffects || currentEnv().reducedTransparency };
}
