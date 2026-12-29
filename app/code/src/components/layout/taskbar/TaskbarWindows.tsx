import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, XSquare } from 'lucide-react';
import { AppWin, WinKind, frontWin, taskbarFace, taskbarGroups, webThumb } from '../../../utils/windows';
import { useWins, winClose, winCloseKind, winFocus, winTaskClick } from '../../../services/windows';
import { pinMenuItem } from '../../../services/pins';
import { MenuItem, useContextMenu } from '../../common/ContextMenu';
import { KIND_ICON, kindName } from '../../windows/kinds';
import { WindowPeek } from '../../windows/WindowPeek';
import type { Box } from '../../../utils/winPeek';
import { smallWorkshopUrl, useModThumb } from '../../../services/modThumbs';
import { useModItemIndex } from '../../mods/modItemEnv';
import { bareId } from '../../../utils/modItem';

/**
 * A window button's face: the thing's own picture (a Workshop preview, a mod's poster or preview)
 * in the same 24px tile as the pins, else its kind's icon.
 */
const TaskFace: React.FC<{ win: AppWin | undefined; kind: WinKind; dim: boolean }> = ({ win, kind, dim }) => {
  const ix = useModItemIndex();
  const mod = win?.kind === 'mod' ? ix?.byId.get(bareId(win.target)) : undefined;
  const web = win ? webThumb(win) : null;
  const modPic = useModThumb(ix?.env.paths, mod?.poster_url || null, mod?.workshop_id || null, null, !web && !!mod);
  const src = web ? smallWorkshopUrl(web) : modPic;
  const [broken, setBroken] = useState<string | null>(null);
  const Icon = KIND_ICON[kind];
  const pic = src && broken !== src ? src : null;
  return (
    <span className={`pz-win-face ${pic ? 'has-pic' : ''} ${dim ? 'is-min' : ''}`} aria-hidden="true">
      {pic ? <img src={pic} alt="" draggable={false} onError={() => setBroken(pic)} /> : <Icon className="pz-win-icon w-4 h-4" />}
    </span>
  );
};

const PEEK_DELAY = 300;
/** From one button to the next while a preview shows: Windows switches at once. */
const PEEK_SWITCH = 60;

/** The open windows on the bar, one button per kind (with a count); hover shows their thumbnails at the button, click restores, minimises or brings to front. */
export const TaskbarWindows: React.FC<{ side: 'bottom' | 'top'; withHelp?: boolean; sep?: boolean }> = ({ side, withHelp = true, sep = true }) => {
  const { t } = useTranslation();
  const s = useWins();
  const showMenu = useContextMenu();
  const [peek, setPeek] = useState<{ kind: WinKind; button: Box; edge?: number; pinned: boolean } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const front = frontWin(s);
  const groups = taskbarGroups(s).filter((g) => withHelp || g.kind !== 'help');
  if (groups.length === 0) return null;

  const later = (f: () => void, ms: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(f, ms);
  };
  const openPeek = (kind: WinKind, el: HTMLElement, pinned: boolean) => {
    window.clearTimeout(timer.current);
    const r = el.getBoundingClientRect();
    // It hangs from the bar's edge (the button sits inside the bar), the dock's without a bar.
    const bar = el.closest('.pz-taskbar, .pz-win-peek')?.getBoundingClientRect();
    const edge = bar ? (side === 'bottom' ? bar.top : bar.bottom) : undefined;
    setPeek({ kind, button: { left: r.left, top: r.top, right: r.right, bottom: r.bottom }, ...(edge !== undefined ? { edge } : {}), pinned });
  };
  const closePeek = () => later(() => setPeek((p) => (p?.pinned ? p : null)), 200);

  const winMenu = (w: AppWin, count: number): MenuItem[] => [
    { label: t('windows.close'), icon: X, slot: 'S', danger: true, onSelect: () => void winClose(w.id) },
    ...(w.kind !== 'help' && w.kind !== 'doctor' && w.kind !== 'metrics' && w.kind !== 'diagnosis' && w.kind !== 'news' ? [pinMenuItem({ kind: w.kind, id: w.target, name: w.title, ...(webThumb(w) ? { img: webThumb(w)! } : {}) })] : []),
    ...(count > 1 ? [{ label: t('windows.closeKind', { kind: kindName(w.kind), count }), icon: XSquare, danger: true, separatorBefore: true, onSelect: () => winCloseKind(w.kind) }] : []),
  ];

  const shownPeek = peek ? groups.find((g) => g.kind === peek.kind) : undefined;
  return (
    <div className="flex items-center gap-1 shrink-0" role="list" aria-label={t('windows.title')} onMouseLeave={closePeek}>
      {sep && <span className="pz-bar-sep w-px h-5 bg-slate-700/80 mx-0.5" aria-hidden="true" />}
      {groups.map(({ kind, wins }) => {
        const isFront = wins.some((w) => w.id === front?.id);
        const label = `${kindName(kind)}${wins.length > 1 ? ` (${wins.length})` : `: ${wins[0].title}`}`;
        return (
          <div key={kind} role="listitem" className="relative shrink-0">
            <button
              type="button"
              data-front={isFront || undefined}
              aria-label={label}
              aria-pressed={isFront}
              aria-expanded={wins.length > 1 ? peek?.kind === kind && peek.pinned : undefined}
              aria-controls={peek?.kind === kind ? `pz-peek-${side}` : undefined}
              onMouseEnter={(e) => {
                const el = e.currentTarget;
                later(() => openPeek(kind, el, false), peek ? PEEK_SWITCH : PEEK_DELAY);
              }}
              onClick={(e) => {
                if (wins.length === 1) {
                  setPeek(null);
                  return winTaskClick(wins[0].id);
                }
                if (peek?.kind === kind && peek.pinned) setPeek(null);
                else openPeek(kind, e.currentTarget, true);
              }}
              onContextMenu={(e) => {
                setPeek(null);
                const w = wins.length === 1 || !(front && wins.some((x) => x.id === front.id)) ? wins[wins.length - 1] : front;
                showMenu(e, winMenu(w, wins.length), { label: w.title, icon: KIND_ICON[w.kind], image: webThumb(w) });
              }}
              className="pz-bar-btn pz-win-task relative w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-800/70 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <TaskFace win={taskbarFace(wins, front?.id)} kind={kind} dim={wins.every((w) => w.state === 'minimised')} />
              {wins.length > 1 && <span className="pz-win-count" aria-hidden="true">{wins.length}</span>}
              {!isFront && <span className="pz-win-task-dot absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full" aria-hidden="true" />}
            </button>
          </div>
        );
      })}
      {peek && shownPeek && (
        <WindowPeek
          key={peek.kind}
          id={`pz-peek-${side}`}
          kind={peek.kind}
          wins={shownPeek.wins}
          button={peek.button}
          edge={peek.edge}
          side={side}
          frontId={front?.id}
          onPick={(id) => {
            setPeek(null);
            winFocus(id);
          }}
          onClose={(id) => void winClose(id)}
          onMenu={(e, w) => showMenu(e, winMenu(w, shownPeek.wins.length))}
          onEnter={() => window.clearTimeout(timer.current)}
          onLeave={closePeek}
          onEscape={() => setPeek(null)}
        />
      )}
    </div>
  );
};
