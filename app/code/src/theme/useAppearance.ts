import { useEffect, useState } from 'react';
import { APPEARANCE_EVENT, Appearance, readAppearance, saveAppearance } from './appearance';

/** The look, kept in step across every screen that reads it; changes apply at once. */
export function useAppearance(): [Appearance, (next: Appearance) => void] {
  const [look, setLook] = useState<Appearance>(() => readAppearance());
  useEffect(() => {
    const onChange = (e: Event) => setLook((e as CustomEvent<Appearance>).detail);
    window.addEventListener(APPEARANCE_EVENT, onChange);
    return () => window.removeEventListener(APPEARANCE_EVENT, onChange);
  }, []);
  return [look, saveAppearance];
}
