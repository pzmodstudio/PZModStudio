import React from 'react';
import { useTranslation } from 'react-i18next';
import { MoreDetails } from '../../common/MoreDetails';
import { goTo } from '../../common/goTo';
import { Go, GoTo, Muted } from './common';

/** Where the MCP server is; an AI app starts it over stdio, so the Studio cannot see a connection. */
export const McpWidget: React.FC<{ path: string | null; go: GoTo }> = ({ path }) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2 text-[12px]">
      <Muted>{t('hub.mcp.how')}</Muted>
      <MoreDetails label={t('hub.mcp.program')}>
        <span className="select-text">{path ?? '…'}</span>
      </MoreDetails>
      <Go to={() => void goTo({screen:'SETTINGS',sub:'MCP'})} className="text-[11.5px] underline text-slate-300">
        {t('hub.mcp.settings')}
      </Go>
    </div>
  );
};

/** The last lines the game wrote to console.txt, read again every few seconds. */
export const ConsoleWidget: React.FC<{ lines: string[] | null; go: GoTo | null }> = ({ lines, go }) => {
  const { t } = useTranslation();
  if (!lines) return <Muted>{t('hub.console.none')}</Muted>;
  return (
    <Go to={go ? () => go('MONITOR') : undefined} className="block w-full">
      <pre className="font-mono text-[11px] leading-relaxed whitespace-pre overflow-hidden text-left">
        {lines.map((l, i) => (
          <div key={i} className={/^ERROR/.test(l) ? 'text-red-300' : /^WARN/.test(l) ? 'text-amber-300' : ''}>
            {l}
          </div>
        ))}
      </pre>
    </Go>
  );
};
