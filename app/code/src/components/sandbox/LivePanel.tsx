import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, Gauge, Loader2 } from 'lucide-react';
import { LivePoint, ModInfo, TranslatedErrorCard } from '../../types';
import { StudioPathsUI } from '../settings/SettingsModule';
import { TauriService } from '../../services/tauri';
import { ResizeHandle, usePanelSize } from '../common/ResizeHandle';
import { clampSize } from '../../utils/panelSize';
import { useGameLive } from '../../hooks/useGameLive';
import { TONE_BAR, TONE_TEXT, fpsTone, gb, heapTone, summarizeLive, worstTone } from '../../utils/liveStrip';
import { PROFILER_MESSAGE, ProfilerState, offersTurnOn, profilerState } from '../../utils/profilerState';
import { ask } from '../common/ask';

interface LivePanelProps {
  paths: StudioPathsUI;
  mods: ModInfo[];
  errorCards: TranslatedErrorCard[];
  /** The mod list changed on disk (the profiler went in). */
  onModsChanged: () => void;
  /** Changes when the live strip is clicked: open the panel and bring it into view. */
  focusToken?: number | null;
  /** Changes when the page is sent to a card (the game's notice): the details fold, the cards get the room. */
  foldToken?: number | null;
  /** The page's head: the Live line goes in it, the details fold open under it. */
  header: (live: React.ReactNode) => React.ReactNode;
  resizer?: React.MutableRefObject<LiveResizer | null>;
}

export interface LiveResizer {
  get: () => number;
  set: (px: number) => void;
  reset: () => void;
}

/** The details are folded unless the player opened them (remembered). */
const OPEN_KEY = 'pz_monitor_details_open';
/** Asked while the game ran: the profiler goes on as soon as the game is closed. */
const PENDING_KEY = 'pz_monitor_profiler_pending';
/** The open panel's body height the player dragged; the log and cards below keep at least LOG_MIN_PX. */
const HEIGHT_KEY = 'pz_monitor_live_height';
const HEIGHT_MIN_PX = 110;
/** The strip's click (or the notice) already answered: a later visit to the Monitor leaves the panel as it is. */
let handledFocus: number | null = null;
let handledFold: number | null = null;
const LOG_MIN_PX = 240;
const TOP = 5;

/**
 * One measure over the last minutes, as a thin line with a hover read-out. One series, one axis:
 * memory gets its own chart, never a second scale on this one.
 */
const LineChart: React.FC<{
  points: LivePoint[];
  value: (p: LivePoint) => number | null;
  format: (v: number) => string;
  title: string;
  floor?: number;
  reference?: { at: number; label: string };
}> = ({ points, value, format, title, floor = 0, reference }) => {
  const { t } = useTranslation();
  const [hover, setHover] = useState<number | null>(null);
  const W = 320;
  const H = 70;
  const values = points.map(value);
  const known = values.filter((v): v is number => v != null);
  if (points.length < 2 || known.length === 0) {
    return <div className="pz-quiet text-[11px] text-slate-500">{title}: {t('monitor.live.chartWaiting')}</div>;
  }
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const span = Math.max(1, t1 - t0);
  const max = Math.max(floor, ...known) * 1.1 || 1;
  const x = (i: number) => ((points[i].t - t0) / span) * W;
  const y = (v: number) => H - (v / max) * H;
  // Unknown moments break the line instead of joining across them.
  const segments: string[] = [];
  let current: string[] = [];
  values.forEach((v, i) => {
    if (v == null) {
      if (current.length > 1) segments.push(current.join(' '));
      current = [];
    } else current.push(`${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  });
  if (current.length > 1) segments.push(current.join(' '));
  const minutes = Math.max(1, Math.round(span / 60000));
  const shown = hover != null ? values[hover] : values[values.length - 1];
  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const at = t0 + ((e.clientX - box.left) / box.width) * span;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(p.t - at) < Math.abs(points[best].t - at)) best = i;
    });
    setHover(best);
  };
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-baseline justify-between text-[11px]">
        <span className="text-slate-400">{title}</span>
        <span className="font-mono text-slate-200">
          {shown != null ? format(shown) : '-'}
          {hover != null && <span className="text-slate-500"> · {new Date(points[hover].t).toLocaleTimeString()}</span>}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-[60px] overflow-visible cursor-crosshair" onMouseMove={onMove} onMouseLeave={() => setHover(null)} role="img" aria-label={title}>
        <line x1={0} y1={H} x2={W} y2={H} stroke="currentColor" className="text-slate-700" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        {reference && reference.at < max && (
          <line x1={0} y1={y(reference.at)} x2={W} y2={y(reference.at)} stroke="currentColor" className="text-slate-600" strokeDasharray="3 3" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        )}
        {segments.map((s, i) => (
          <polyline key={i} points={s} fill="none" stroke="currentColor" className="text-sky-400" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        ))}
        {hover != null && <line x1={x(hover)} y1={0} x2={x(hover)} y2={H} stroke="currentColor" className="text-slate-400" strokeWidth={1} vectorEffect="non-scaling-stroke" />}
      </svg>
      <div className="pz-quiet flex justify-between text-[10px] text-slate-500">
        <span>{t('monitor.live.minutesAgo', { count: minutes })}</span>
        {reference && reference.at < max && <span>{reference.label}</span>}
        <span>{t('monitor.live.now')}</span>
      </div>
    </div>
  );
};


/**
 * Monitor's Live line and its details (Full mode). The line sits in the page's head and says what
 * is happening now: game closed or running, memory, CPU, FPS when known, the session's Lua errors.
 * The details fold open under it on demand (remembered): FPS over the last minutes, memory and CPU,
 * the mods whose Lua takes the most time now (from the Studio's profiler) and the session's errors
 * as cards come. The same snapshot as the MCP tool game_live and the Studio Link's overlay.
 */
export const LivePanel: React.FC<LivePanelProps> = ({ paths, mods, errorCards, onModsChanged, focusToken = null, foldToken = null, header, resizer }) => {
  const { t } = useTranslation();
  const { snap: live, refresh } = useGameLive();
  // Switched on here: said at once, before the next reading says it.
  const [justOn, setJustOn] = useState(false);
  const snap = live && justOn && !live.profiler_on ? { ...live, profiler_on: true } : live;
  const [open, setOpen] = useState<boolean>(() => localStorage.getItem(OPEN_KEY) === 'true');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<boolean>(() => localStorage.getItem(PENDING_KEY) === 'true');
  // The cards there when the game was first seen running are not "new".
  const seenCards = useRef<Set<string> | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = usePanelSize(HEIGHT_KEY, HEIGHT_MIN_PX, 4000);
  const resizeBody = (px: number) => {
    const body = bodyRef.current;
    const page = body?.closest('section')?.parentElement;
    if (!body || !page) return;
    const room = page.getBoundingClientRect().bottom - body.getBoundingClientRect().top - LOG_MIN_PX;
    setHeight(Math.round(clampSize(px, HEIGHT_MIN_PX, room)));
  };
  useEffect(() => {
    if (!resizer) return;
    resizer.current = open ? { get: () => bodyRef.current?.offsetHeight ?? 0, set: resizeBody, reset: () => setHeight(null) } : null;
    return () => {
      resizer.current = null;
    };
  });

  useEffect(() => {
    if (live?.profiler_on) setJustOn(false);
  }, [live?.profiler_on]);

  // The strip was clicked: the details open (and stay open next time).
  useEffect(() => {
    if (focusToken == null || focusToken === handledFocus) return;
    handledFocus = focusToken;
    setOpen(true);
    localStorage.setItem(OPEN_KEY, 'true');
  }, [focusToken]);

  // Sent to a card: the details fold for this visit, the player's choice is kept for the next.
  useEffect(() => {
    if (foldToken == null || foldToken === handledFold) return;
    handledFold = foldToken;
    setOpen(false);
  }, [foldToken]);

  const running = !!snap?.running;
  useEffect(() => {
    if (!running) seenCards.current = null;
    else if (!seenCards.current) seenCards.current = new Set(errorCards.map((c) => c.id));
  }, [running, errorCards]);

  const exceptions = useMemo(() => errorCards.filter((c) => c.severity === 'EXCEPTION'), [errorCards]);
  const newest = exceptions.slice(-4).reverse();

  const markPending = (on: boolean) => {
    setPending(on);
    if (on) localStorage.setItem(PENDING_KEY, 'true');
    else localStorage.removeItem(PENDING_KEY);
  };
  const switchOn = async () => {
    setBusy(true);
    try {
      await TauriService.setProfiler(paths, true);
      setJustOn(true);
      refresh();
      markPending(false);
      onModsChanged();
    } catch {
      // Already shown by TauriService.
    } finally {
      setBusy(false);
    }
  };
  const turnOn = async () => {
    if (!(await ask(t('gameTime.confirmOn')))) return;
    // While the game runs the list cannot be written (the game writes it back when it closes):
    // the wish is kept, and done the moment the game is seen closed.
    if (snap?.running) markPending(true);
    else await switchOn();
  };
  useEffect(() => {
    if (!snap || snap.running || !pending || busy) return;
    if (snap.profiler_on) markPending(false);
    else void switchOn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap, pending]);

  const turnOnButton = pending ? (
    <span className="shrink-0 text-[11px] text-amber-300">{t('monitor.live.profilerPending')}</span>
  ) : (
    <button data-tone="neutral"
      type="button"
      onClick={() => void turnOn()}
      disabled={busy}
      className="pz-btn shrink-0 flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold bg-sky-600 hover:bg-sky-500 text-white cursor-pointer disabled:opacity-60"
    >
      {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
      {t('monitor.live.profilerTurnOn')}
    </button>
  );

  if (!snap) return <>{header(null)}</>;

  // Game closed: one line; the profiler can be switched on ahead, so the first start already measures.
  if (!snap.running) {
    return (
      <>
        {header(
          <span data-object="live" className="flex flex-1 min-w-[16rem] flex-wrap items-center gap-x-2 gap-y-1">
            <span data-part="badge" className="px-1.5 py-0.5 rounded border border-slate-700 text-slate-400 text-[10px] font-bold uppercase tracking-wide">{t('monitor.live.badgeClosed')}</span>
            <Gauge className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
            <span data-part="readings" className="pz-quiet text-[11px] text-slate-400 flex-1 min-w-[12rem]">{snap.profiler_on ? t('monitor.live.closedProfilerOn') : t('monitor.live.closedProfilerOff')}</span>
            {!snap.profiler_on && turnOnButton}
          </span>
        )}
      </>
    );
  }

  const toggleOpen = () => {
    const next = !open;
    setOpen(next);
    localStorage.setItem(OPEN_KEY, String(next));
  };

  const link = snap.link;
  const pState = profilerState(snap);
  const prof = pState === 'measuring' ? snap.profiler : null;
  const sum = summarizeLive(snap);
  const fps = sum?.fps ?? null;
  const frameMs = sum?.frameMs ?? null;
  const worst = sum?.worstMs ?? null;
  const heapMax = link?.heap_mb != null ? snap.ram_max_mb : null;
  const heapPct = link?.heap_mb != null && heapMax ? Math.min(100, Math.round((link.heap_mb / heapMax) * 100)) : null;
  const heapT = link?.heap_mb != null && heapMax ? heapTone(link.heap_mb, heapMax) : 'ok';
  const nameOf = (id: string | null, name: string) => (id ? mods.find((m) => m.mod_id === id)?.name ?? (name || id) : t('monitor.live.theGame'));
  const topMods = prof?.mods.slice(0, TOP) ?? [];
  const topShare = topMods[0]?.ms_per_s ?? 0;
  const charted = snap.history.length >= 2;

  const line = (
    <button data-tone="neutral"
      type="button"
      onClick={toggleOpen}
      aria-expanded={open}
      data-object="live"
      title={open ? t('monitor.live.detailsHide') : t('monitor.live.detailsShow')}
      className="pz-btn pz-btn-quiet flex flex-1 min-w-[16rem] flex-wrap items-center gap-x-2 gap-y-1 px-1.5 py-0.5 -my-0.5 hover:bg-slate-800/40 cursor-pointer text-left"
    >
      <span data-part="badge" className="px-1.5 py-0.5 rounded border border-emerald-700 text-emerald-300 text-[10px] font-bold uppercase tracking-wide">{t('monitor.live.badge')}</span>
      <span data-part="readings" className="pz-crt flex flex-wrap items-center gap-1.5 text-[11.5px] font-mono">
        {fps != null && <span data-part="reading" className={`px-1.5 rounded bg-slate-950/70 font-bold ${TONE_TEXT[fpsTone(fps)]}`} title={t('liveStrip.fpsTip')}>{t('monitor.live.sumFps', { fps: Math.round(fps) })}</span>}
        {link?.heap_mb != null && heapMax ? (
          <span data-part="reading" className={`px-1.5 rounded bg-slate-950/70 ${TONE_TEXT[heapT]}`} title={t('liveStrip.heapTip')}>{t('monitor.live.sumHeap', { used: gb(link.heap_mb), max: gb(heapMax) })}</span>
        ) : snap.ram_mb != null ? (
          <span data-part="reading" className="px-1.5 rounded bg-slate-950/70 text-slate-300">{t('monitor.live.sumRam', { gb: gb(snap.ram_mb) })}</span>
        ) : null}
        {snap.cpu_percent != null && <span data-part="reading" className="px-1.5 rounded bg-slate-950/70 text-slate-300" title={t('liveStrip.cpuTip')}>{t('monitor.live.sumCpu', { pct: Math.round(snap.cpu_percent) })}</span>}
        {link && <span data-part="reading" className={`px-1.5 rounded bg-slate-950/70 ${link.errors > 0 ? 'text-red-300 font-bold' : 'text-emerald-300'}`} title={t('liveStrip.errorsTip')}>{t('monitor.live.sumErrors', { count: link.errors })}</span>}
      </span>
      <span data-part="more" className="pz-quiet ml-auto flex items-center gap-0.5 text-[11px] text-slate-400">
        {open ? <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" /> : <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />}
        {t('monitor.live.details')}
      </span>
    </button>
  );

  return (
    <>
      {header(line)}
      {open && (
        <section aria-label={t('monitor.live.title')} data-help="monitor.live" className="pz-panel pz-surface-glass border-emerald-900/60 shrink-0">
          <div ref={bodyRef} style={height != null ? { height } : undefined} className="grid content-start gap-x-5 gap-y-3 px-4 py-2.5 lg:grid-cols-3 overflow-y-auto">
            {/* Frames and memory */}
            <div className="flex flex-col gap-2 min-w-0">
              {charted ? (
                <LineChart
                  points={snap.history}
                  value={(p) => p.fps}
                  format={(v) => t('monitor.live.fpsValue', { fps: Math.round(v) })}
                  title={t('monitor.live.fpsTitle')}
                  floor={60}
                  reference={{ at: 30, label: t('monitor.live.fps30') }}
                />
              ) : (
                <div className="pz-quiet text-[11px] text-slate-500">{t('monitor.live.chartWaiting')}</div>
              )}
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[11.5px]">
                {frameMs != null && fps != null && (
                  <>
                    <dt className="text-slate-500">{t('monitor.live.frame')}</dt>
                    <dd className={`font-mono ${worst != null ? TONE_TEXT[worstTone(worst)] : 'text-slate-200'}`} title={t('liveStrip.worstTip')}>{t('monitor.live.frameValue', { ms: frameMs.toFixed(1), worst: Math.round(worst ?? 0) })}</dd>
                  </>
                )}
                {link?.mode && <>
                  <dt>{t('perf.sim')}</dt>
                  <dd>{t(`perf.mode.${link.mode}`)} · {link.ticks_s == null ? '—' : `${link.ticks_s.toFixed(1)} ticks/s`}{link.sim_pct != null && ` · ${Math.round(link.sim_pct)}%`}</dd>
                  <dt>{t('perf.ui')}</dt>
                  <dd>{link.ui_delay_ms == null ? '—' : `${link.ui_delay_ms} ms`}</dd>
                  <dd className="col-span-2 text-ink-3">{t('perf.scope')}</dd>
                  {!!link.gap_ms && <dd className="col-span-2 text-warn-300">{t('perf.gap',{ms:link.gap_ms})}</dd>}
                </>}
                {link?.heap_mb != null && (
                  <>
                    <dt className="text-slate-500">{t('monitor.live.heap')}</dt>
                    <dd className={`font-mono ${heapPct != null ? TONE_TEXT[heapT] : 'text-slate-200'}`} title={t('liveStrip.heapTip')}>
                      {snap.ram_max_mb ? t('monitor.live.heapValue', { used: gb(link.heap_mb), max: gb(snap.ram_max_mb) }) : t('monitor.live.heapNoLimit', { used: gb(link.heap_mb) })}
                    </dd>
                  </>
                )}
                {snap.ram_mb != null && (
                  <>
                    <dt className="text-slate-500">{t('monitor.live.process')}</dt>
                    <dd className="font-mono text-slate-200">{t('monitor.live.processValue', { gb: gb(snap.ram_mb), free: gb(snap.pc_free_mb) })}</dd>
                  </>
                )}
                {snap.cpu_percent != null && (
                  <>
                    <dt className="text-slate-500">{t('monitor.live.cpu')}</dt>
                    <dd className="font-mono text-slate-200">{`${snap.cpu_percent.toFixed(0)} %`}</dd>
                  </>
                )}
              </dl>
              {heapPct != null && (
                <div className="h-1.5 rounded bg-slate-800 overflow-hidden" title={t('liveStrip.heapTip')} role="img" aria-label={t('monitor.live.heap')}>
                  <div className={`h-full ${TONE_BAR[heapT]} transition-[width] duration-700`} style={{ width: `${heapPct}%` }} />
                </div>
              )}
              {charted && <LineChart points={snap.history} value={(p) => (p.heap_mb ?? p.ram_mb ?? null)} format={(v) => `${gb(v)} GB`} title={snap.history.some((p) => p.heap_mb != null) ? t('monitor.live.heapTitle') : t('monitor.live.ramTitle')} />}
            </div>

            {/* Mods' Lua time now */}
            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex items-center gap-2 text-[11px]">
                <Gauge className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                <span className="font-bold text-slate-200">{t('monitor.live.luaTitle')}</span>
                {prof && <span className="ml-auto font-mono text-slate-400">{t('monitor.live.luaTotal', { ms: prof.total_ms_per_s.toFixed(1), pct: prof.share_percent.toFixed(1) })}</span>}
              </div>
              {prof ? (
                topMods.length > 0 ? (
                  <div className="flex flex-col gap-1">
                    {topMods.map((m) => (
                      <div key={m.mod_id ?? 'game'} className="flex items-center gap-2 text-[11.5px]" title={t('monitor.live.luaRowTip', { calls: m.calls, worst: m.worst })}>
                        <span className="w-40 truncate text-slate-100">{nameOf(m.mod_id, m.name)}</span>
                        <span className="flex-1 h-1.5 rounded bg-slate-800 overflow-hidden">
                          <span className={`block h-full rounded ${m.ms_per_s >= 5 ? 'bg-amber-500' : 'bg-sky-500'}`} style={{ width: `${topShare > 0 ? Math.max(2, (m.ms_per_s / topShare) * 100) : 0}%` }} />
                        </span>
                        <span className="w-20 text-right font-mono text-slate-200">{t('monitor.live.msPerS', { ms: m.ms_per_s.toFixed(1) })}</span>
                      </div>
                    ))}
                    <div className="pz-quiet text-[10.5px] text-slate-500">{t('monitor.live.luaHow', { cost: prof.cost_ms_per_s.toFixed(2), handlers: prof.handlers })}</div>
                  </div>
                ) : (
                  <div className="pz-quiet text-[11px] text-slate-500">{t('monitor.live.luaNone')}</div>
                )
              ) : (
                <>
                  <span className="pz-quiet text-[11px] text-slate-400">{t(PROFILER_MESSAGE[pState as Exclude<ProfilerState, 'measuring'>])}</span>
                  {offersTurnOn(pState) && <span className="self-start">{turnOnButton}</span>}
                </>
              )}
            </div>

            {/* Errors as they come */}
            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="text-[11px] font-bold text-slate-200">{t('monitor.live.errorsTitle')}</div>
              {link ? (
                link.errors > 0 ? (
                  <div className="flex flex-col gap-0.5 text-[11.5px]">
                    <span className="text-red-300 font-bold">{t('monitor.live.errorsCount', { count: link.errors })}</span>
                    {link.error_mods.slice(0, 3).map((g) => (
                      <span key={g.name} className="text-slate-300 truncate">
                        {g.name || t('monitor.live.theGame')} <span className="font-mono text-slate-500">×{g.count}</span>
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-[11.5px] text-emerald-300">{t('monitor.live.errorsNone')}</span>
                )
              ) : (
                <span className="pz-quiet text-[11px] text-slate-500">{t('monitor.live.noLink')}</span>
              )}
              {newest.length > 0 && (
                <div className="flex flex-col gap-1">
                  {newest.map((c) => {
                    const fresh = seenCards.current != null && !seenCards.current.has(c.id);
                    return (
                      <div key={c.id} className={`pz-chip rounded-md border px-2 py-1 text-[11px] ${fresh ? 'border-red-700/70 bg-red-950/30' : 'border-slate-800 bg-slate-950/40'}`}>
                        <div className="flex items-center gap-1.5">
                          {fresh && <span className="px-1 rounded bg-red-800 text-red-100 text-[9.5px] font-bold uppercase">{t('monitor.live.newCard')}</span>}
                          <span className="truncate text-slate-100">{c.title}</span>
                        </div>
                        {c.mod_name && <div className="truncate text-slate-400">{c.mod_name}</div>}
                      </div>
                    );
                  })}
                </div>
              )}
              {link && (
                <div className="pz-quiet text-[10.5px] text-slate-500">
                  {link.overlay ? t('monitor.live.overlayOn', { cost: link.cost_ms_per_s.toFixed(2) }) : t('monitor.live.overlayOff', { cost: link.cost_ms_per_s.toFixed(2) })}
                </div>
              )}
            </div>
          </div>
        </section>
      )}
      {open && (
        <ResizeHandle
          axis="y"
          className="flex h-3 mb-1"
          getSize={() => bodyRef.current?.offsetHeight ?? 0}
          setSize={resizeBody}
          onReset={() => setHeight(null)}
          title={t('monitor.resize.liveTitle')}
          label={t('monitor.resize.liveLabel')}
        />
      )}
    </>
  );
};
