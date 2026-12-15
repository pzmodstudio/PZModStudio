import React from 'react';
import { useTranslation } from 'react-i18next';
import type { DedicatedServerStatus, PZServerConfig } from '../../../types';
import { Go, GoTo, Muted } from './common';
import { Span, itemsFor } from '../hubReflow';

/** The servers this PC hosts (Zomboid/Server) and which one the Studio is running now. */
export const ServersWidget: React.FC<{ list: PZServerConfig[] | null; status: DedicatedServerStatus | null; span: Span; go: GoTo | null }> = ({ list, status, span, go }) => {
  const { t } = useTranslation();
  if (!list) return <Muted>{t('hub.servers.reading')}</Muted>;
  if (list.length === 0) return <Muted>{t('hub.servers.none')}</Muted>;
  const open = go ? () => go('SERVERS') : undefined;
  return (
    <div className="hub-flow">
      {list.slice(0, itemsFor(5, span)).map((s) => {
        const on = !!status?.is_running && status.server_name === s.name;
        return (
          <Go key={s.file_path} to={open} className="hub-row w-full">
            <span className="min-w-0 truncate">{s.name}</span>
            <span className={`hub-r text-xs ${on ? 'text-emerald-300 font-bold' : ''}`}>
              {on ? t('hub.servers.running') : t('hub.servers.off')} · {t('hub.servers.mods', { count: s.mods.length })}
            </span>
          </Go>
        );
      })}
    </div>
  );
};
