import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Lock, Unlock, RotateCcw } from 'lucide-react';
import type { AppProfile, ModInfo } from '../../types';
import type { StudioPathsUI } from '../settings/SettingsModule';
import type { StarredEntry } from '../../utils/starred';
import { useAppearance } from '../../theme/useAppearance';
import { useGameLive } from '../../hooks/useGameLive';
import { Button } from '../../theme/ui';
import { useCanvas } from './useCanvas';
import { HubCard } from './HubCard';
import { HubLevel, themeFrame, widgetDef } from './hubWidgets';
import { BoardLayout, placedCards, resetCardLook, resetCardText, setCardLook, setCardSize, showCard } from './hubLayout';
import { Span, itemsFor, widthsFor, fitSize, fittedSpan } from './hubReflow';
import { cardLocked, collectionOf, favoriteCards, lastPlayedByProfile, profileRows, weekCycle } from './hubData';
import { useBrain, useConsoleTail, useDisk, useMcpPath, useServers, useSessionDiffs, useSteamRunning } from './useHubData';
import { GoTo } from './widgets/common';
import { CollectionWidget } from './widgets/CollectionWidget';
import { diskTotals } from './diskTotals';
import { workshopItems } from './refugeData';
import { FoldersWidget } from './widgets/FoldersWidget';
import { AccountsWidget } from './widgets/AccountsWidget';
import { WeekWidget } from './widgets/WeekWidget';
import { ProfilesWidget } from './widgets/ProfilesWidget';
import { FavoritesWidget } from './widgets/FavoritesWidget';
import { ServersWidget } from './widgets/ServersWidget';
import { DoctorWidget } from './widgets/DoctorWidget';
import { LiveWidget } from './widgets/LiveWidget';
import { NotesWidget } from './widgets/PlayerWidgets';
import { CalendarWidget } from './widgets/CalendarWidget';
import { ConsoleWidget, McpWidget } from './widgets/DevWidgets';
import { NewsWidget } from './widgets/NewsWidget';
import { useGameNews } from './useGameNews';
import { useUpdateCycle } from '../whatsnew/cycle/useUpdateCycle';
import { BuildsWidget } from './widgets/BuildsWidget';
import { Ghost, ghostOf, pickerCards, placeCard } from './hubPicker';
import { HubCardPicker, HubGhost } from './HubCardPicker';

export interface BoardProps {
  level: HubLevel;
  board: BoardLayout;
  onBoard: (next: BoardLayout) => void;
  paths: StudioPathsUI;
  mods: ModInfo[];
  profile: AppProfile | null;
  profiles: AppProfile[];
  starred: StarredEntry[];
  go: GoTo;
  onShowMod: (modId: string) => void;
  picking: boolean;
  onPicking: (open: boolean) => void;
}

/** The Hub's cards: each reads only what it shows, and only while it is on the board. */
export const HubBoard: React.FC<BoardProps> = ({ level, board, onBoard, paths, mods, profile, profiles, starred, go, onShowMod, picking, onPicking }) => {
  const { t } = useTranslation();
  const [look] = useAppearance();
  const { snap } = useGameLive();
  const grid = useRef<HTMLDivElement>(null);
  const [reset, setReset] = useState(false);
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const hasProfile = !!profile;
  const simple = level === 'simple';
  const [gridWidth, setGridWidth] = useState(1200);
  useLayoutEffect(() => {
    const el = grid.current;
    if (!el) return;
    setGridWidth(el.clientWidth);
    const observer = new ResizeObserver(([entry]) => setGridWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const widths = widthsFor(simple, gridWidth);

  const placed = placedCards(board, level).filter((c) => c.id !== 'live' || !!snap?.running);
  const { boxes, start, preset, preview, height } = useCanvas(grid, board, placed.map(c => c.id), gridWidth, onBoard);
  const choices = pickerCards(board, level, hasProfile).map((c) => ({ ...c, size: fitSize(c.size, widths) }));
  const on = new Set([...placed.map((c) => c.id), ...(picking ? choices.map((c) => c.id) : []), ...(ghost ? [ghost.id] : [])]);
  const open = (id: string) => on.has(id) && !cardLocked(!!widgetDef(id)?.needsProfile, hasProfile);
  const spans: Record<string, Span> = Object.fromEntries([...choices, ...placed].map((c) => [c.id, fittedSpan(ghost?.id === c.id ? ghost.size : c.size, widths)]));
  for (const [id, box] of Object.entries(boxes)) {
    spans[id] = box.width < 480 ? 'narrow' : box.width < 900 ? 'wide' : 'full';
  }
  const workshopCount = useMemo(() => workshopItems(mods), [mods]);
  const activeIds = useMemo(() => mods.filter((m) => m.enabled).map((m) => m.mod_id), [mods]);

  const disk = useDisk(paths, on.has('collection') || on.has('folders'));
  const steam = useSteamRunning(paths, on.has('accounts'));
  const brain = useBrain(paths, activeIds, open('week') || open('doctor') || open('profiles') || (hasProfile && on.has('calendar')));
  const diffs = useSessionDiffs(paths, open('profiles'));
  const servers = useServers(paths, open('servers'));
  const mcp = useMcpPath(on.has('mcp'));
  const tail = useConsoleTail(paths, on.has('console'), itemsFor(8, spans.console ?? 'narrow'));
  const news = useGameNews(paths, on.has('news'));
  const cycle = useUpdateCycle(paths, on.has('news'), 5 * 60 * 1000);

  const nameOf = (id: string) => mods.find((m) => m.mod_id === id)?.name ?? id;
  const goIf = hasProfile ? go : null;
  const lastGame = brain.overview ? [brain.overview.last_report?.brief, ...brain.overview.recent].find((s) => s && s.kind === 'client' && !s.live) ?? null : null;

  const played = useMemo(() => (brain.overview?.recent ?? []).filter((s) => s.kind === 'client').map((s) => s.started), [brain.overview]);

  const body = (id: string): React.ReactNode => {
    const span = spans[id] ?? 'narrow';
    switch (id) {
      case 'collection':
        return <CollectionWidget data={collectionOf(disk.report, mods, hasProfile)} totals={disk.report ? diskTotals(disk.report) : null} measuredAt={disk.at} busy={disk.busy} failed={disk.failed} onMeasure={() => void disk.measure()} go={goIf} />;
      case 'accounts':
        return <AccountsWidget steam={steam} paths={paths} count={workshopCount} go={goIf} />;
      case 'week':
        return <WeekWidget week={brain.period ? weekCycle(brain.period, brain.overview, brain.since) : null} simple={simple} compact={simple && span === 'narrow'} go={goIf} />;
      case 'profiles':
        return <ProfilesWidget rows={profileRows(profiles, profile?.id ?? null, lastPlayedByProfile(diffs ?? {}))} profiles={profiles} report={disk.report} last={lastGame} max={itemsFor(simple ? 2 : 4, span)} go={goIf} />;
      case 'favorites':
        return <FavoritesWidget cards={favoriteCards(starred, mods)} max={itemsFor(simple ? 3 : 6, span)} onShow={hasProfile ? onShowMod : null} />;
      case 'folders':
        return <FoldersWidget paths={paths} report={disk.report} />;
      case 'servers':
        return <ServersWidget list={servers.list} status={servers.status} span={span} go={goIf} />;
      case 'doctor':
        return <DoctorWidget overview={brain.overview} activeIds={activeIds} nameOf={nameOf} span={span} go={goIf} />;
      case 'live':
        return <LiveWidget go={goIf} />;
      case 'notes':
        return <NotesWidget span={span} />;
      case 'calendar':
        return <CalendarWidget span={span} played={played} />;
      case 'mcp':
        return <McpWidget path={mcp} go={go} />;
      case 'console':
        return <ConsoleWidget lines={tail} go={goIf} />;
      case 'news':
        return <NewsWidget data={news.data} busy={news.busy} failed={news.failed} onRefresh={news.refresh} max={itemsFor(simple ? 2 : 3, span)} cycle={cycle.view} go={goIf} />;
      case 'builds':
        return <BuildsWidget paths={paths} />;
      default:
        return null;
    }
  };

  const right = (id: string): React.ReactNode => {
    if (id === 'profiles' && profiles.length) return <span className="pz-quiet text-[11px] normal-case tracking-normal text-slate-400">{profiles.length}</span>;
    if (id === 'favorites') {
      const n = favoriteCards(starred, mods).length;
      return n ? <span className="pz-quiet text-[11px] normal-case tracking-normal text-slate-400">{t('hub.favorites.count', { count: n })}</span> : null;
    }
    if (id === 'console') return <span className="text-[10px] normal-case tracking-normal font-mono text-slate-400">console.txt</span>;
    return null;
  };

  const pick = (id: string) => {
    onPicking(false);
    setGhost(ghostOf(board, level, id, hasProfile));
  };
  const confirm = () => {
    if (ghost) onBoard(placeCard(board, level, ghost));
    setGhost(null);
  };
  return (
    <>
    <div className="pz-actions border-b border-line-soft pb-2">
      {!board.frozen && (
        <Button size="sm" onClick={() => onPicking(true)} aria-haspopup="dialog" disabled={choices.length === 0 || !!ghost} title={choices.length === 0 ? t('hub.add.allOn') : undefined}>
          <Plus className="w-3.5 h-3.5" aria-hidden="true" /> {t('hub.add.button')}
        </Button>
      )}
      <Button size="sm" aria-pressed={!!board.frozen} onClick={() => { setReset(false); setGhost(null); onPicking(false); onBoard({ ...board, frozen: !board.frozen }); }}>
        {board.frozen ? <Lock size={14} /> : <Unlock size={14} />}
        {t(board.frozen ? 'hub.layout.unlock' : 'hub.layout.lock')}
      </Button>
      {!board.frozen && <>
        <Button size="sm" onClick={() => setReset(!reset)}><RotateCcw size={14} />{t('hub.layout.reset')}</Button>
        {reset ? <Button size="sm" tone="danger" onClick={() => { setReset(false); onBoard({ ...board, order: [], sizes: {}, canvas: undefined, narrow: undefined }); }}>{t('hub.layout.confirm')}</Button>
          : <span className="pz-quiet flex-[1_1_18rem] text-xs">{t('hub.layout.hint')}</span>}
      </>}
    </div>
    <div ref={grid} className={`hub-board pz-stagger${simple ? ' hub-board-simple' : ''}`}
      style={{ position: 'relative', paddingTop: height ? height + 22 : undefined, overflowAnchor: 'none' }}>
      {preview && <div aria-hidden="true" className={preview.blocked ? 'hub-target hub-blocked' : 'hub-target'} style={preview.box}>
        <span>{preview.blocked ? '⊘ ' : ''}{t(`hub.card.${preview.id}`)} · {Math.round(preview.box.width)} × {Math.round(preview.box.height)}</span>
      </div>}
      {placed.map((c) => {
        const def = widgetDef(c.id)!;
        return (
          <HubCard
            key={c.id}
            id={c.id}
            title={t(`hub.card.${c.id}`)}
            right={right(c.id)}
            widths={widths}
            size={fitSize(c.size, widths)}
            span={spans[c.id]}
            look={c.look}
            themeFrame={themeFrame(def, look.theme)}
            theme={look.theme}
            locked={cardLocked(def.needsProfile, hasProfile)}
            dragging={preview?.id === c.id}
            box={boxes[c.id]}
            frozen={!!board.frozen}
            controls={{
              setSize: (s) => preset(c.id, s, setCardSize(board, c.id, s)),
              setLook: (l) => onBoard(setCardLook(board, c.id, l)),
              resetLook: () => onBoard(resetCardLook(board, c.id)),
              resetText: () => onBoard(resetCardText(board, c.id)),
              remove: () => onBoard(showCard(board, level, c.id, false)),
              start: (e, edge) => start(e, c.id, edge),
            }}
          >
            {body(c.id)}
          </HubCard>
        );
      })}
      {ghost && (
        <HubGhost widths={widths} ghost={{ ...ghost, size: fitSize(ghost.size, widths) }} title={t(`hub.card.${ghost.id}`)} onSize={(size) => setGhost({ ...ghost, size })} onAdd={confirm} onCancel={() => setGhost(null)}>
          {body(ghost.id)}
        </HubGhost>
      )}
      {!board.frozen && <div className="hub-size-xl flex flex-wrap items-center gap-2" style={{ gridColumn: '1 / -1' }}>
        <Button size="sm" onClick={() => onPicking(true)} aria-haspopup="dialog" disabled={choices.length === 0 || !!ghost} title={choices.length === 0 ? t('hub.add.allOn') : undefined}>
          <Plus className="w-3.5 h-3.5" aria-hidden="true" /> {t('hub.add.button')}
        </Button>
        <span className="pz-quiet text-[11px] text-slate-500">{t('hub.add.hint')}</span>
      </div>}
      {picking && <HubCardPicker cards={choices} preview={body} onPick={pick} onClose={() => onPicking(false)} />}
    </div>
    </>
  );
};
