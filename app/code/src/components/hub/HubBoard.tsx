import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import type { AppProfile, ModInfo } from '../../types';
import type { StudioPathsUI } from '../settings/SettingsModule';
import type { StarredEntry } from '../../utils/starred';
import { useAppearance } from '../../theme/useAppearance';
import { useGameLive } from '../../hooks/useGameLive';
import { Button } from '../../theme/ui';
import { HubCard } from './HubCard';
import { HubLevel, themeFrame, widgetDef } from './hubWidgets';
import { BoardLayout, moveCard, placedCards, resetCardLook, resetCardText, setCardLook, setCardSize, showCard, stepCard } from './hubLayout';
import { Span, itemsFor, spanOf } from './hubReflow';
import { cardLocked, collectionOf, favoriteCards, lastPlayedByProfile, profileRows, weekCycle } from './hubData';
import { useBrain, useConsoleTail, useDisk, useMcpPath, useServers, useSessionDiffs, useSteamRunning } from './useHubData';
import { GoTo } from './widgets/common';
import { CollectionWidget } from './widgets/CollectionWidget';
import { diskTotals } from './diskTotals';
import { FoldersWidget } from './widgets/FoldersWidget';
import { AccountsWidget } from './widgets/AccountsWidget';
import { WeekWidget } from './widgets/WeekWidget';
import { ProfilesWidget } from './widgets/ProfilesWidget';
import { FavoritesWidget } from './widgets/FavoritesWidget';
import { ServersWidget } from './widgets/ServersWidget';
import { DoctorWidget } from './widgets/DoctorWidget';
import { LiveWidget } from './widgets/LiveWidget';
import { CalculatorWidget, NotesWidget } from './widgets/PlayerWidgets';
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
  const [dragging, setDragging] = useState<string | null>(null);
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const hasProfile = !!profile;
  const simple = level === 'simple';

  const placed = placedCards(board, level).filter((c) => c.id !== 'live' || !!snap?.running);
  const choices = pickerCards(board, level, hasProfile);
  const on = new Set([...placed.map((c) => c.id), ...(picking ? choices.map((c) => c.id) : []), ...(ghost ? [ghost.id] : [])]);
  const open = (id: string) => on.has(id) && !cardLocked(!!widgetDef(id)?.needsProfile, hasProfile);
  const spans: Record<string, Span> = Object.fromEntries([...choices, ...placed].map((c) => [c.id, spanOf(ghost?.id === c.id ? ghost.size : c.size, simple)]));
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
        return <AccountsWidget steam={steam} />;
      case 'week':
        return <WeekWidget week={brain.period ? weekCycle(brain.period, brain.overview, brain.since) : null} compact={simple} go={goIf} />;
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
        return <NotesWidget />;
      case 'calendar':
        return <CalendarWidget span={span} played={played} />;
      case 'calculator':
        return <CalculatorWidget span={span} />;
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
    <div className={`hub-board pz-stagger${simple ? ' hub-board-simple' : ''}`}>
      {placed.map((c) => {
        const def = widgetDef(c.id)!;
        return (
          <HubCard
            key={c.id}
            id={c.id}
            title={t(`hub.card.${c.id}`)}
            right={right(c.id)}
            size={c.size}
            span={spans[c.id]}
            look={c.look}
            themeFrame={themeFrame(def, look.theme)}
            theme={look.theme}
            locked={cardLocked(def.needsProfile, hasProfile)}
            dragging={dragging === c.id}
            controls={{
              setSize: (s) => onBoard(setCardSize(board, c.id, s)),
              setLook: (l) => onBoard(setCardLook(board, c.id, l)),
              resetLook: () => onBoard(resetCardLook(board, c.id)),
              resetText: () => onBoard(resetCardText(board, c.id)),
              step: (d) => onBoard(stepCard(board, level, c.id, d)),
              remove: () => onBoard(showCard(board, level, c.id, false)),
              dragStart: () => setDragging(c.id),
              drop: (after) => {
                if (dragging) onBoard(moveCard(board, level, dragging, c.id, after));
                setDragging(null);
              },
            }}
          >
            {body(c.id)}
          </HubCard>
        );
      })}
      {ghost && (
        <HubGhost ghost={ghost} title={t(`hub.card.${ghost.id}`)} onSize={(size) => setGhost({ ...ghost, size })} onAdd={confirm} onCancel={() => setGhost(null)}>
          {body(ghost.id)}
        </HubGhost>
      )}
      <div className="hub-size-xl flex flex-wrap items-center gap-2" style={{ gridColumn: '1 / -1' }}>
        <Button size="sm" onClick={() => onPicking(true)} aria-haspopup="dialog" disabled={choices.length === 0 || !!ghost} title={choices.length === 0 ? t('hub.add.allOn') : undefined}>
          <Plus className="w-3.5 h-3.5" aria-hidden="true" /> {t('hub.add.button')}
        </Button>
        <span className="pz-quiet text-[11px] text-slate-500">{t('hub.add.hint')}</span>
      </div>
      {picking && <HubCardPicker cards={choices} preview={body} onPick={pick} onClose={() => onPicking(false)} />}
    </div>
  );
};
