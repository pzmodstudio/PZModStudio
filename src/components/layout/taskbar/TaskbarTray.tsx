import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Bell, CheckCircle2, Download, Gamepad2, Loader2, PackageOpen, Server, X } from 'lucide-react';
import type { SteamDownloads } from '../../../types';
import { TraySlot } from '../../../utils/taskbar';
import { MenuItem, useContextMenu } from '../../common/ContextMenu';

export interface TrayActions {
  openDownloads?: () => void;
  openGame: () => void;
  openServer?: () => void;
  toggleNotices: (el: HTMLElement) => void;
  noticesOpen: boolean;
}

export interface TrayTexts {
  download: string;
  game: string;
  server: string;
  downloadMenu: MenuItem[];
}

/** A tray button, or only a status when there is nowhere to go (Simple has no Servers screen). */
const StatusButton: React.FC<{ open?: () => void; className: string; label: string; bind: (l: string) => object; children: React.ReactNode }> = ({ open, className, label, bind, children }) =>
  open ? (
    <button type="button" className={className} aria-label={label} {...bind(label)} onClick={open}>
      {children}
    </button>
  ) : (
    <span role="status" tabIndex={0} className={`${className} !cursor-default`} aria-label={label} {...bind(label)}>
      {children}
    </span>
  );

const pct = (p: number | null | undefined) => (p == null ? null : Math.round(p * 100));

/** The tray: one small button per thing going on, nothing when nothing is. */
export const TaskbarTray: React.FC<{
  slots: TraySlot[];
  narrow: boolean;
  phase: SteamDownloads['phase'] | null;
  texts: TrayTexts;
  actions: TrayActions;
  bind: (label: string) => object;
  hideTip: () => void;
}> = ({ slots, narrow, phase, texts, actions, bind, hideTip }) => {
  const { t } = useTranslation();
  const showMenu = useContextMenu();
  const btn = 'pz-bar-btn pz-tray-item relative shrink-0 h-8 flex items-center gap-1.5 rounded-lg px-2 text-[11px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 cursor-pointer hover:bg-slate-800/70';

  const bar = (p: number | null) => (
    <span className="pz-tray-progress absolute left-2 right-2 bottom-1 h-[3px] rounded-full bg-slate-700/70 overflow-hidden" aria-hidden="true">
      {p == null ? <span className="block h-full w-1/3 bg-sky-400/80 animate-pulse" /> : <span className="block h-full bg-sky-400 transition-[width] duration-700" style={{ width: `${p}%` }} />}
    </span>
  );

  return (
    <div className="pz-tray shrink-0 flex items-center gap-0.5" role="group" aria-label={t('taskbar.tray')}>
      {slots.map((s) => {
        if (s.kind === 'job') {
          const p = pct(s.job.progress);
          const label = [s.job.title, s.job.detail, p != null ? `${p}%` : null].filter(Boolean).join('\n');
          const Tag = s.job.onOpen ? 'button' : 'span';
          return (
            <Tag
              key={s.id}
              {...(s.job.onOpen ? { type: 'button' as const } : { tabIndex: 0, role: 'status' })}
              className={`${btn} text-slate-200 ${s.job.onOpen ? '' : '!cursor-default'}`}
              aria-label={label}
              {...bind(label)}
              onClick={s.job.onOpen}
              onContextMenu={(e) => {
                if (!s.job.onCancel) return;
                hideTip();
                showMenu(e, [{ label: t('taskbar.cancel'), icon: X, danger: true, onSelect: s.job.onCancel }]);
              }}
            >
              <Loader2 className="w-4 h-4 text-sky-300 animate-spin" aria-hidden="true" />
              {!narrow && <span className="max-w-[9rem] truncate">{s.job.title}</span>}
              {!narrow && p != null && <span className="font-mono text-sky-200">{p}%</span>}
              {bar(p)}
            </Tag>
          );
        }
        if (s.kind === 'download') {
          const Icon = s.state === 'ok' ? CheckCircle2 : s.state === 'failed' ? AlertTriangle : phase === 'installing' ? PackageOpen : Download;
          const tone = s.state === 'ok' ? 'text-emerald-300' : s.state === 'failed' ? 'text-amber-300' : 'text-sky-300';
          const p = s.state === 'active' ? (phase === 'installing' ? 100 : pct(s.progress)) : null;
          return (
            <button
              key={s.id}
              type="button"
              className={`${btn} ${tone}`}
              aria-label={texts.download}
              {...bind(texts.download)}
              onClick={actions.openDownloads}
              disabled={!actions.openDownloads}
              onContextMenu={(e) => {
                if (texts.downloadMenu.length === 0) return;
                hideTip();
                showMenu(e, texts.downloadMenu);
              }}
            >
              <Icon className={`w-4 h-4 ${s.state === 'active' && p == null ? 'animate-pulse' : ''}`} aria-hidden="true" />
              {!narrow && p != null && <span className="font-mono">{p}%</span>}
              {s.state === 'active' && bar(p)}
            </button>
          );
        }
        if (s.kind === 'server') {
          return (
            <StatusButton key={s.id} open={actions.openServer} className={`${btn} text-slate-200`} label={texts.server} bind={bind}>
              <span className="relative">
                <Server className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                <span className="absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
              </span>
              {!narrow && s.name && <span className="max-w-[8rem] truncate">{s.name}</span>}
            </StatusButton>
          );
        }
        if (s.kind === 'game') {
          return (
            <button key={s.id} type="button" className={`${btn} text-slate-200`} aria-label={texts.game} {...bind(texts.game)} onClick={actions.openGame}>
              <span className="relative">
                <Gamepad2 className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                <span className="absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
              </span>
              {!narrow && s.build && <span className="font-mono">{s.build}</span>}
            </button>
          );
        }
        const label = s.unread > 0 ? t('taskbar.noticesUnread', { count: s.unread }) : t('taskbar.notices');
        return (
          <button
            key={s.id}
            type="button"
            className={`${btn} ${s.unread > 0 ? 'text-amber-200' : 'text-slate-400'}`}
            aria-label={label}
            aria-haspopup="dialog"
            aria-expanded={actions.noticesOpen}
            {...bind(label)}
            onClick={(e) => {
              hideTip();
              actions.toggleNotices(e.currentTarget);
            }}
          >
            <Bell className="w-4 h-4" aria-hidden="true" />
            {s.unread > 0 && <span className="pz-tray-count min-w-[1.1rem] h-4 px-1 rounded-full bg-amber-500 text-[10px] font-bold text-slate-950 flex items-center justify-center">{s.unread}</span>}
          </button>
        );
      })}
    </div>
  );
};
