import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import i18next from 'i18next';
import { Volume2 } from 'lucide-react';
import { uiSoundStore } from '../../services/uiSound';
import { turnUiOn } from '../../utils/soundQuick';
import { type SplashFilmInfo, cueOpacity, cueShift, cueTop, filmIntroDone, filmVolume, parseSplashInfo } from './splashCues';
import { SPLASH_PHRASE_LOOK } from './splashLook';
import { SEAM_FADE_MS, startLoopUnder } from './splashSeam';

interface SplashFilmProps {
  leaving: boolean;
  onFail: () => void;
  onIntroDone: () => void;
}

const START_WAIT_MS = 5000;
const FLOOR_GAP_PX = 24;

const base = () => {
  const b = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  return b.endsWith('/') ? b : `${b}/`;
};
const splashUrl = (file: string) => `${base()}splash/${file}`;

const playWithSound = async (v: HTMLVideoElement, volume: number): Promise<void> => {
  v.volume = volume;
  v.muted = volume <= 0;
  try {
    await v.play();
  } catch (e) {
    if (v.muted) throw e;
    v.muted = true;
    await v.play();
  }
};

export const SplashFilm: React.FC<SplashFilmProps> = ({ leaving, onFail, onIntroDone }) => {
  const film = useRef<HTMLVideoElement>(null);
  const loop = useRef<HTMLVideoElement>(null);
  const [info, setInfo] = useState<SplashFilmInfo | null>(null);
  const [t, setT] = useState(0);
  const [ended, setEnded] = useState(false);
  const [silent, setSilent] = useState(() => filmVolume(uiSoundStore.get()) === 0);
  const [room, setRoom] = useState<{ viewH: number; floor: number; heights: number[] } | null>(null);
  const phrases = useRef<(HTMLHeadingElement | null)[]>([]);
  const failRef = useRef(onFail);
  const doneRef = useRef(onIntroDone);
  failRef.current = onFail;
  doneRef.current = onIntroDone;

  useEffect(() => {
    let alive = true;
    fetch(splashUrl('splash.json'))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((raw) => {
        const parsed = parseSplashInfo(raw);
        if (!alive) return;
        if (parsed) setInfo(parsed);
        else failRef.current();
      })
      .catch(() => alive && failRef.current());
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const v = film.current;
    if (!v) return;
    let started = false;
    let alive = true;
    const fail = () => alive && failRef.current();
    const onPlaying = () => {
      started = true;
    };
    v.addEventListener('playing', onPlaying);
    v.addEventListener('error', fail);
    const wait = window.setTimeout(() => !started && fail(), START_WAIT_MS);
    playWithSound(v, filmVolume(uiSoundStore.get())).catch(fail);
    return () => {
      alive = false;
      window.clearTimeout(wait);
      v.removeEventListener('playing', onPlaying);
      v.removeEventListener('error', fail);
      v.pause();
    };
  }, []);

  useEffect(() => {
    if (ended) return;
    let frame = 0;
    const tick = () => {
      const v = film.current;
      if (v) setT(v.currentTime);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [ended]);

  useEffect(() => {
    if (info && (ended || filmIntroDone(info, t))) doneRef.current();
  }, [info, t, ended]);

  const onFilmEnded = () => {
    const l = loop.current;
    const v = film.current;
    if (!l || !v) return setEnded(true);
    l.volume = v.volume;
    l.muted = v.muted;
    startLoopUnder(l).then(() => setEnded(true), () => setEnded(true));
  };

  useEffect(() => {
    if (!leaving) return;
    const step = window.setInterval(() => {
      for (const v of [film.current, loop.current]) if (v) v.volume = Math.max(0, v.volume - 0.08);
    }, 50);
    return () => window.clearInterval(step);
  }, [leaving]);

  useLayoutEffect(() => {
    if (!info) return;
    const measure = () => {
      const panel = document.querySelector('[data-splash-floor]')?.getBoundingClientRect().top ?? window.innerHeight;
      setRoom({ viewH: window.innerHeight, floor: panel - FLOOR_GAP_PX, heights: phrases.current.map((h) => h?.offsetHeight ?? 0) });
    };
    measure();
    void document.fonts?.ready.then(measure);
    window.addEventListener('resize', measure);
    const box = document.querySelector('[data-splash-floor]');
    const watch = typeof ResizeObserver === 'undefined' || !box ? null : new ResizeObserver(measure);
    if (box) watch?.observe(box);
    return () => {
      window.removeEventListener('resize', measure);
      watch?.disconnect();
    };
  }, [info]);

  const soundOn = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    const next = turnUiOn(uiSoundStore.get());
    uiSoundStore.set(next);
    const volume = filmVolume(next);
    for (const v of [film.current, loop.current]) {
      if (!v) continue;
      v.volume = volume;
      v.muted = false;
    }
    setSilent(false);
  };

  const now = ended ? Infinity : t;
  const video = 'absolute inset-0 w-full h-full object-cover';

  return (
    <>
      <div className="absolute inset-0 overflow-hidden bg-black pointer-events-none" aria-hidden="true">
        {info?.loop && <video ref={loop} src={splashUrl(info.loop)} className={video} loop playsInline muted preload="auto" />}
        <video
          ref={film}
          src={splashUrl('splash.webm')}
          className={video}
          style={{ opacity: ended ? 0 : 1, transition: `opacity ${SEAM_FADE_MS}ms linear` }}
          playsInline
          muted
          preload="auto"
          onEnded={onFilmEnded}
        />
        {info?.phrases.map((c, i) => {
          const look = SPLASH_PHRASE_LOOK[c.line];
          return (
            <h2
              key={i}
              ref={(h) => {
                phrases.current[i] = h;
              }}
              className={`pz-splash-line absolute w-max max-w-[90vw] text-3xl sm:text-5xl md:text-6xl font-serif tracking-widest leading-relaxed ${look.color} ${look.glow}`}
              style={{
                left: `${c.x * 100}%`,
                top: room ? `${cueTop(c.y, room.viewH, room.floor, room.heights[i] ?? 0)}px` : `${c.y * 100}%`,
                transform: cueShift(c.align),
                textAlign: c.align,
                opacity: cueOpacity(c, now),
                fontFamily: 'Georgia, Cambria, "Times New Roman", Times, serif',
                letterSpacing: '0.09em',
              }}
            >
              "{i18next.t(`splash.${look.text}`)}"
            </h2>
          );
        })}
      </div>
      {silent && !leaving && (
        <button
          type="button"
          onClick={soundOn}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && e.stopPropagation()}
          title={i18next.t('splash.soundOnHint')}
          className="pz-splash-sound absolute z-10 right-4 bottom-4 flex items-center gap-1.5 rounded-full border border-neutral-700/80 bg-black/60 px-3 py-1.5 text-[11px] font-mono tracking-wider uppercase text-neutral-300 hover:text-white hover:border-neutral-500 outline-none focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer"
        >
          <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
          {i18next.t('splash.soundOn')}
        </button>
      )}
    </>
  );
};
