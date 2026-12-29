import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { introStore, introSrc } from '../../services/intro';

export function IntroSound({ leaving }: {leaving:boolean}) {
  const { t } = useTranslation();
  const prefs = introStore.use();
  const ref = useRef<HTMLAudioElement>(null);
  const [failed,setFailed] = useState(false);
  const src = introSrc('audio',prefs.audio);
  useEffect(() => {
    const a = ref.current;
    if (!a || !src) return;
    if (leaving) {
      const timer = setInterval(() => { a.volume = Math.max(0,a.volume-.08); if (!a.volume) a.pause(); },50);
      return () => clearInterval(timer);
    }
    a.volume = prefs.volume / 100;
    if (prefs.muted || !prefs.volume) { a.pause(); return; }
    void a.play().catch(() => setFailed(true));
  }, [prefs, src, leaving]);
  if (!src) return null;
  return <>
    <audio ref={ref} src={src} loop onError={() => setFailed(true)} onPlaying={() => setFailed(false)} />
    {failed && !leaving && <span role="status" className="text-xs text-white">{t('introMedia.error')}</span>}
  </>;
}
