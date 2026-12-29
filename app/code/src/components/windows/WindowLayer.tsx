import { AdvancedLive } from '../sandbox/AdvancedLive';
import { FloatingDoctor } from '../doctor/FloatingDoctor';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppWin, HalfZone, Rect, SnapZone, assistCandidates, frontWin, mruOrder, oppositeHalf, stackIndex, switchStep, winKeyAction } from '../../utils/windows';
import {
  appArea, getWins, setWindowLayer, useWins, winById, winClose, winFocus, winKeyDown, winOutside, winRefit, winSnap, winToggleMax,
} from '../../services/windows';
import { AppWindow } from './AppWindow';
import { ExploreHost, ExploreViewer } from './ExploreViewer';
import { NewsViewer } from './NewsViewer';
import { ModViewer } from './ModViewer';
import { DiagnosisViewer } from '../diagnosis/DiagnosisViewer';
import { ProfileViewer } from './ProfileViewer';
import { SnapAssist } from './SnapAssist';
import { WindowErrorBoundary } from './WindowErrorBoundary';
import { WinCard } from './WinCard';
import { KEEP_SELECTOR, keyScope } from './focusScope';
import { useTaskbar } from '../../services/taskbar';
import { TaskbarWindows } from '../layout/taskbar/TaskbarWindows';
import { ViewerHost, ViewerHostContext } from './viewerHost';
import { publishModItemEnv } from '../mods/modItemEnv';
import './windows.css';

const Body: React.FC<{ win: AppWin }> = ({ win }) =>
  win.kind === 'metrics' ? <AdvancedLive /> : win.kind === 'news' ? <NewsViewer win={win} /> : win.kind === 'mod' ? <ModViewer win={win} /> : win.kind === 'profile' ? <ProfileViewer win={win} /> : win.kind === 'diagnosis' ? <DiagnosisViewer win={win} /> : <ExploreViewer win={win} />;

const sameRect = (a: Rect, b: Rect) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

/** Focus into a window: its frame, or the help's panel. */
const focusFrame = (w: AppWin | null | undefined, frames: Map<string, HTMLElement>) => {
  if (!w) return;
  const el = w.external ? document.querySelector<HTMLElement>('[data-help-panel]') : frames.get(w.id);
  el?.focus({ preventScroll: true });
};

const WindowSwitcher: React.FC<{ wins: AppWin[]; index: number; z: number; onPick: (index: number) => void }> = ({ wins, index, z, onPick }) => {
  const { t } = useTranslation();
  return (
    <div data-window-keep className="fixed inset-0 flex items-center justify-center pointer-events-none" style={{ zIndex: z }}>
      <div role="listbox" aria-label={t('windows.switcher')} aria-activedescendant={wins[index] ? `pz-switch-${wins[index].id}` : undefined} className="pz-win-switcher pointer-events-auto flex flex-wrap justify-center gap-2 p-3 rounded-2xl max-w-[min(90vw,900px)]">
        {wins.map((w, n) => (
          <div
            key={w.id}
            id={`pz-switch-${w.id}`}
            role="option"
            aria-selected={n === index}
            onPointerDown={(e) => {
              e.preventDefault();
              onPick(n);
            }}
            className="pz-win-card w-44 rounded-lg cursor-pointer"
          >
            <WinCard win={w} compact />
          </div>
        ))}
      </div>
    </div>
  );
};

/** The session's windows over the screens, with the keys, the background click and Snap Assist. */
export const WindowLayer: React.FC<{ host: ViewerHost }> = ({ host }) => {
  // Every list of mods (screens and windows) reads the same data: published from here, where it all arrives.
  useLayoutEffect(() => publishModItemEnv(host));
  const s = useWins();
  const bar = useTaskbar();
  const [area, setArea] = useState<Rect>(() => appArea());
  const frames = useRef(new Map<string, HTMLElement>());
  const [assist, setAssist] = useState<{ forId: string; zone: HalfZone } | null>(null);
  const [switcher, setSwitcher] = useState<{ ids: string[]; index: number } | null>(null);
  const front = frontWin(s);

  // The app's window or the screens' room changed: the area follows and the windows fit in it again.
  useLayoutEffect(() => {
    const fit = () => {
      const next = appArea();
      setArea((a) => (sameRect(a, next) ? a : next));
      winRefit();
    };
    fit();
    window.addEventListener('resize', fit);
    const main = document.querySelector('main.pz-main');
    const watch = main ? new ResizeObserver(fit) : null;
    if (main) watch?.observe(main);
    return () => {
      window.removeEventListener('resize', fit);
      watch?.disconnect();
    };
  }, []);

  // A window that just opened gets the focus.
  const known = useRef(new Set<string>());
  useEffect(() => {
    for (const w of s.wins) if (!known.current.has(w.id) && !w.external) focusFrame(w, frames.current);
    known.current = new Set(s.wins.map((w) => w.id));
  }, [s.wins]);

  const close = useCallback((id: string) => {
    const back = winClose(id);
    if (back) back.focus({ preventScroll: true });
    else focusFrame(frontWin(getWins()), frames.current);
    setAssist((a) => (a?.forId === id ? null : a));
  }, []);

  const snapped = useCallback((id: string, zone: SnapZone) => {
    const other = oppositeHalf(zone);
    setAssist(other && assistCandidates(getWins(), id).length > 0 ? { forId: id, zone: other } : null);
  }, []);

  // Keys: Ctrl+Tab switcher, Esc / Ctrl+W, Ctrl+arrows. Text fields keep theirs.
  const latest = useRef({ switcher, close, snapped });
  latest.current = { switcher, close, snapped };
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const sw = latest.current.switcher;
      if (sw) {
        if (e.key === 'Escape') setSwitcher(null);
        else if (e.key === 'Tab') setSwitcher({ ...sw, index: switchStep(sw.index, sw.ids.length, e.shiftKey ? -1 : 1) });
        else if (e.key === 'Enter') return pick(sw);
        else return;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      // A window's look menu, and any open right-click menu (ring or list), take Esc first.
      if (e.key === 'Escape' && document.querySelector('.pz-win-look, .pz-radial, .pz-ctx-menu')) return;
      const st = getWins();
      const f = frontWin(st);
      const action = winKeyAction(e, keyScope(), st.wins.length, !!f);
      if (!action) return;
      e.preventDefault();
      e.stopPropagation();
      if (action === 'cycle' || action === 'cycle-back') {
        const ids = mruOrder(st).map((w) => w.id);
        setSwitcher({ ids, index: ids.length > 1 ? switchStep(0, ids.length, action === 'cycle' ? 1 : -1) : 0 });
        return;
      }
      if (!f) return;
      if (action === 'close') return latest.current.close(f.id);
      if (action === 'min') return winKeyDown(f.id);
      if (f.external) return;
      if (action === 'max') return f.state !== 'maximised' && winToggleMax(f.id);
      const zone: HalfZone = action === 'snap-left' ? 'left' : 'right';
      winSnap(f.id, zone);
      latest.current.snapped(f.id, zone);
    };
    const pick = (sw: { ids: string[]; index: number }) => {
      setSwitcher(null);
      const id = sw.ids[sw.index];
      if (!id) return;
      winFocus(id);
      requestAnimationFrame(() => focusFrame(winById(id), frames.current));
    };
    const up = (e: KeyboardEvent) => {
      const sw = latest.current.switcher;
      if (sw && (e.key === 'Control' || e.key === 'Meta')) pick(sw);
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
    };
  }, []);

  // A press on the background sends the viewers to the taskbar (a modal open keeps them).
  useEffect(() => {
    const press = (e: PointerEvent) => {
      if (e.button !== 0 || !(e.target instanceof Element) || e.target.closest(KEEP_SELECTOR)) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      setAssist(null);
      winOutside();
    };
    document.addEventListener('pointerdown', press, true);
    return () => document.removeEventListener('pointerdown', press, true);
  }, []);

  const needsExplore = s.wins.some((w) => w.kind === 'workshop' || w.kind === 'collection');
  const top = s.wins.length + 2;
  const assistFor = assist ? winById(assist.forId) : undefined;
  const choices = assist && assistFor && assistFor.snap === oppositeHalf(assist.zone) ? assistCandidates(s, assist.forId) : [];

  return (
    <ViewerHostContext.Provider value={host}>
      <ExploreHost active={needsExplore}>
        <div ref={setWindowLayer} data-window-layer className="pz-win-layer fixed inset-0 pointer-events-none z-[44]">
          {s.wins.filter(w=>w.kind==='doctor' && w.state==='minimised').map(w=><FloatingDoctor key={'avatar'+w.id} id={w.id}/>)}
          {s.wins
            .filter((w) => !w.external)
            .map((w) => (
              <AppWindow
                key={w.id}
                win={w}
                area={area}
                z={stackIndex(s, w.id)}
                front={front?.id === w.id}
                onClose={() => close(w.id)}
                onSnapped={(zone) => snapped(w.id, zone)}
                frameRef={(el) => {
                  if (el) frames.current.set(w.id, el);
                  else frames.current.delete(w.id);
                }}
              >
                <WindowErrorBoundary key={`${w.kind}:${w.target}`}>
                  {w.kind === 'doctor' ? host.companion : <Body win={w} />}
                </WindowErrorBoundary>
              </AppWindow>
            ))}
          {assist && choices.length > 0 && (
            <SnapAssist
              zone={assist.zone}
              area={area}
              z={top}
              wins={choices}
              onPick={(id) => {
                winSnap(id, assist.zone);
                setAssist(null);
                requestAnimationFrame(() => focusFrame(winById(id), frames.current));
              }}
              onDone={() => setAssist(null)}
            />
          )}
          {/* No taskbar: the windows' buttons sit in a small dock in the corner. */}
          {!bar.on && s.wins.some((w) => !w.external) && (
            <div data-window-keep className="pz-win-peek fixed left-3 bottom-3 p-1 rounded-xl" style={{ zIndex: top + 2 }}>
              <TaskbarWindows side="bottom" withHelp={false} sep={false} />
            </div>
          )}
          {switcher && (
            <WindowSwitcher
              wins={switcher.ids.map((id) => winById(id)).filter((w): w is AppWin => !!w)}
              index={switcher.index}
              z={top + 1}
              onPick={(i) => {
                const id = switcher.ids[i];
                setSwitcher(null);
                if (!id) return;
                winFocus(id);
                requestAnimationFrame(() => focusFrame(winById(id), frames.current));
              }}
            />
          )}
        </div>
      </ExploreHost>
    </ViewerHostContext.Provider>
  );
};
