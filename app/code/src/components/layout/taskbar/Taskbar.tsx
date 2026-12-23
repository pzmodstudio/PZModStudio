import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Check, LayoutTemplate, Settings2, X } from 'lucide-react';
import type { StudioPathsUI } from '../../../types';
import { useDownloads } from '../../../services/downloads';
import { barOrigin } from '../../../utils/downloads';
import { markNoticesRead, setModulesSlot, setPinsSlot, useTaskbar, useTrayNotices, useWindowsSlot } from '../../../services/taskbar';
import { pickLayout, useLayoutId, useWorkLayouts } from '../../../services/workLayout';
import { layoutIds, layoutName } from '../../../utils/workLayouts';
import { withKeys } from '../../../utils/shortcuts';
import { goTo } from '../../common/goTo';
import { TRAY_NARROW_PX, TrayJob, trayBusy, traySlots } from '../../../utils/taskbar';
import { type MenuItem, useContextMenu } from '../../common/ContextMenu';
import { barMenuItems } from '../../../services/screenMenu';
import { DownloadBatch, useDownloadDone } from '../SteamDownloadsBar';
import { formatBytes } from '../../../utils/bytes';
import { TaskbarTray } from './TaskbarTray';
import { TaskbarWindows } from './TaskbarWindows';
import { TrayNotices } from './TrayNotices';
import { TraySound } from './TraySound';
import { menuEventAt, useBarTip } from './useBarTip';
import { useUiMode } from '../../../hooks/useUiMode';
import { useTrayStatus } from './useTrayStatus';
import './taskbar.css';

interface Props {
  paths?: StudioPathsUI;
  /** The installed game's version, said beside the running game. */
  gameBuild: string | null;
  batches: DownloadBatch[];
  onStopWaiting: (profileId: string) => void;
  onOpenGame: () => void;
  onOpenServer?: () => void;
  /** Long jobs (copies, freezing a build) from the job registry, when there is one. */
  jobs?: TrayJob[];
}

const gb = (mb: number) => (mb / 1024).toFixed(1);

const TaskbarLayouts: React.FC<{ side: 'bottom' | 'top' }> = ({ side }) => {
  const { t } = useTranslation();
  const tip = useBarTip(side);
  const showMenu = useContextMenu();
  const s = useWorkLayouts();
  const id = useLayoutId();
  const name = layoutName(s, id, t);
  const label = `${withKeys(t, t('layouts.title'), 'nextLayout')}: ${name}`;
  const open = (e: React.MouseEvent<HTMLButtonElement>) => {
    tip.hide();
    const items: MenuItem[] = [
      ...layoutIds(s).map((l) => ({ label: layoutName(s, l, t), icon: l === id ? Check : undefined, title: t(`layouts.blurb.${l.startsWith('own:') ? 'own' : l}`), onSelect: () => pickLayout(l) })),
      { label: t('layouts.manage'), icon: Settings2, separatorBefore: true, onSelect: () => void goTo({ screen: 'SETTINGS', sub: 'LOOK', target: 'settings.look.layouts' }) },
    ];
    showMenu(menuEventAt(e, side, items.length), items);
  };
  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-haspopup="menu"
        aria-label={label}
        aria-keyshortcuts="Control+Shift+L"
        {...tip.bind(label)}
        className="pz-bar-btn shrink-0 w-8 h-8 flex items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800/70 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        <LayoutTemplate className="w-4 h-4" aria-hidden="true" />
      </button>
      {tip.node}
    </>
  );
};

/** The bar at the window's edge as the work layout sets it; nothing when it is off or set elsewhere. */
export const Taskbar: React.FC<Props & { where: 'bottom' | 'top' }> = ({ where, ...props }) => {
  const s = useTaskbar();
  return s.on && s.position === where ? <TaskbarBody side={where} autoHide={s.autoHide} {...props} /> : null;
};

const TaskbarBody: React.FC<Props & { side: 'bottom' | 'top'; autoHide: boolean }> = ({ side, autoHide, paths, gameBuild, batches, onStopWaiting, onOpenGame, onOpenServer, jobs = [] }) => {
  const { t } = useTranslation();
  const tip = useBarTip(side);
  const showMenu = useContextMenu();
  // Simple has no Monitor: the game opens Diagnostics there.
  const simple = useUiMode()[0] === 'simple';
  const windowsSlot = useWindowsSlot();
  const { view, info, openPage } = useDownloads();
  const steam = view?.steam ?? null;
  const [done, setDone] = useDownloadDone(steam);
  const active = steam && steam.phase !== 'idle' ? steam : null;
  const { res, serverName } = useTrayStatus(paths);
  const notices = useTrayNotices();
  const game = res?.processes.find((p) => p.kind === 'game') ?? null;
  const server = res?.processes.find((p) => p.kind === 'server') ?? null;
  const percent = active?.total_bytes && active.done_bytes != null ? Math.min(1, active.done_bytes / active.total_bytes) : null;

  const slots = traySlots({
    download: { active: !!active, percent, done: done ? (done.ok ? 'ok' : 'failed') : null, waiting: batches.length },
    game: { running: !!game, build: gameBuild },
    server: { running: !!server, name: serverName },
    notices: { unread: notices.unread, total: notices.list.length },
    jobs,
  });

  // What each tray item says on hover.
  const names = new Map([...info].map(([id, i]) => [id, i.title] as [string, string]));
  const label = (items: string[]) => {
    const first = items.length ? names.get(items[0]) ?? items[0] : t('steamDownloads.someItem');
    return items.length > 1 ? t('steamDownloads.andMore', { name: first, count: items.length - 1 }) : first;
  };
  const from = view ? barOrigin(view.rows, t) : null;
  const downloadText = [
    active ? `${t(`steamDownloads.phase.${active.phase}`)}: ${label(active.items)}${percent != null ? ` · ${Math.round(percent * 100)}%` : ''}` : null,
    active?.phase === 'downloading' && active.total_bytes != null ? `${active.done_bytes != null ? `${formatBytes(active.done_bytes)} / ` : ''}${formatBytes(active.total_bytes)}${active.rate_mbps ? ` · ${active.rate_mbps.toFixed(0)} Mbps` : ''}` : null,
    !active && done ? (done.ok ? t('steamDownloads.done', { name: label(done.items) }) : t('steamDownloads.failed', { name: label(done.items), result: done.result })) : null,
    !active && !done && batches.length > 0 ? t('steamDownloads.batchWaiting') : null,
    active && from ? t('downloads.from', { origin: from }) : null,
    ...batches.map((b) => t('steamDownloads.batch', { name: b.name, arrived: Math.max(0, b.total - b.left), total: b.total })),
    t('taskbar.downloadClick'),
  ].filter(Boolean).join('\n');
  const downloadMenu: MenuItem[] = [
    ...(openPage ? [{ label: t('downloads.goTo'), icon: ArrowRight, slot: 'N' as const, onSelect: openPage }] : []),
    ...batches.map((b, n) => ({ label: `${t('taskbar.stopWaiting')}: ${b.name}`, title: t('steamDownloads.stopWaiting'), icon: X, separatorBefore: n === 0, onSelect: () => onStopWaiting(b.profileId) })),
    ...(done && !active ? [{ label: t('backend.dismiss'), icon: X, separatorBefore: true, onSelect: () => setDone(null) }] : []),
  ];
  const use = (p: { ram_mb: number; cpu_percent: number | null } | null) => (p ? t('taskbar.uses', { gb: gb(p.ram_mb), cpu: p.cpu_percent != null ? Math.round(p.cpu_percent) : '–' }) : '');
  const gameText = [gameBuild ? t('taskbar.gameBuild', { build: gameBuild }) : t('taskbar.game'), use(game), t(simple ? 'taskbar.gameClickSimple' : 'taskbar.gameClick')].filter(Boolean).join('\n');
  const serverText = [serverName ? t('taskbar.serverNamed', { name: serverName }) : t('taskbar.server'), use(server), onOpenServer ? t('taskbar.serverClick') : null].filter(Boolean).join('\n');

  // Narrow windows: icons only in the tray.
  const root = useRef<HTMLDivElement | null>(null);
  const [narrow, setNarrow] = useState(false);
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const fit = () => {
      setNarrow(el.clientWidth < TRAY_NARROW_PX);
      const cs = getComputedStyle(el);
      setHeight(el.offsetHeight + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom));
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  // The room it takes, for what sits fixed at that edge (toasts, the help); none while it hides itself.
  useEffect(() => {
    const css = document.documentElement.style;
    const name = side === 'bottom' ? '--pz-taskbar-bottom' : '--pz-taskbar-top';
    css.setProperty(name, autoHide ? '0px' : `${height}px`);
    return () => css.setProperty(name, '0px');
  }, [side, autoHide, height]);

  const [notesAt, setNotesAt] = useState<number | null>(null);
  const closeNotes = useCallback(() => setNotesAt(null), []);
  const [soundOpen, setSoundOpen] = useState(false);
  const toggleNotices = (el: HTMLElement) => {
    if (notesAt !== null) return setNotesAt(null);
    markNoticesRead();
    const bar = root.current?.getBoundingClientRect();
    setNotesAt(bar ? Math.max(8, bar.right - el.getBoundingClientRect().right) : 8);
  };
  useEffect(() => {
    if (notesAt !== null && notices.unread > 0) markNoticesRead();
  }, [notesAt, notices.unread]);

  // Auto-hide: in when the pointer reaches the edge or focus comes in; out a moment after it leaves.
  const [shown, setShown] = useState(!autoHide);
  const leave = useRef<number | undefined>(undefined);
  const peek = () => {
    window.clearTimeout(leave.current);
    setShown(true);
  };
  const away = () => {
    window.clearTimeout(leave.current);
    leave.current = window.setTimeout(() => setShown(false), 700);
  };
  useEffect(() => {
    setShown(!autoHide);
    return () => window.clearTimeout(leave.current);
  }, [autoHide]);
  const hidden = autoHide && !shown && notesAt === null && !soundOpen;
  const busy = trayBusy(slots);
  const busyAt = jobs.find((j) => j.progress != null)?.progress ?? percent;

  const bar = (
    <div
      ref={root}
      data-side={side}
      data-auto={autoHide || undefined}
      className={`pz-taskbar relative shrink-0 h-11 flex items-center gap-2 px-2 bg-slate-900/95 ${side === 'bottom' ? 'border-t' : 'border-b'} border-slate-800`}
      role="toolbar"
      aria-label={t('taskbar.title')}
      // Its empty part and what has no menu of its own: the bar's menu, not the column's.
      onContextMenu={(e) => showMenu(e, barMenuItems())}
      onMouseEnter={autoHide ? peek : undefined}
      onMouseLeave={autoHide ? away : undefined}
      onFocus={autoHide ? peek : undefined}
      onBlur={autoHide ? (e) => !e.currentTarget.contains(e.relatedTarget as Node) && away() : undefined}
    >
      <TaskbarLayouts side={side} />
      <div ref={setModulesSlot} className="shrink-0 h-full flex items-center empty:hidden" />
      <div ref={setPinsSlot} className="flex-1 min-w-0 h-full flex items-center" />
      {windowsSlot && createPortal(<TaskbarWindows side={side} />, windowsSlot)}
      <span className="pz-bar-sep w-px h-6 bg-slate-700/80" aria-hidden="true" />
      <TaskbarTray
        slots={slots}
        narrow={narrow}
        phase={active?.phase ?? null}
        texts={{ download: downloadText, game: gameText, server: serverText, downloadMenu }}
        actions={{ openDownloads: openPage, openGame: onOpenGame, openServer: onOpenServer, toggleNotices, noticesOpen: notesAt !== null }}
        bind={tip.bind}
        hideTip={tip.hide}
      />
      <TraySound side={side} bind={tip.bind} hideTip={tip.hide} onOpen={setSoundOpen} />
      {notesAt !== null && <TrayNotices side={side} right={notesAt} onClose={closeNotes} />}
      {tip.node}
    </div>
  );

  // Above the help button while its notices are open.
  if (!autoHide) return <div data-help="shell.taskbar" className={`pz-taskbar-wrap relative shrink-0 ${notesAt !== null || soundOpen ? 'z-[60]' : 'z-[45]'}`}>{bar}</div>;
  return (
    <>
      <div className={`pz-taskbar-edge fixed left-0 right-0 z-[79] h-1.5 ${side === 'bottom' ? 'bottom-0' : 'top-0'}`} onMouseEnter={peek} aria-hidden="true">
        {busy && hidden && (
          <span className="pz-taskbar-busy absolute inset-x-0 bottom-0 top-0 bg-slate-800/80 overflow-hidden">
            {busyAt == null ? <span className="block h-full w-1/3 bg-sky-400/80 animate-pulse" /> : <span className="block h-full bg-sky-400" style={{ width: `${Math.round(busyAt * 100)}%` }} />}
          </span>
        )}
      </div>
      <div data-help="shell.taskbar" className={`pz-taskbar-wrap pz-taskbar-float fixed left-0 right-0 z-[58] transition-transform duration-200 ${side === 'bottom' ? 'bottom-0' : 'top-0'}`} style={{ transform: hidden ? `translateY(${side === 'bottom' ? '100%' : '-100%'})` : undefined }}>
        {bar}
      </div>
    </>
  );
};
