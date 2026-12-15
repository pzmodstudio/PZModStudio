import React, { useEffect, useState } from 'react';
import { Code2, Layers } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MCP_GROUPS, MCP_RESOURCES, McpGroup, descriptionLine, mcpToolCount, resourceKey } from './mcpTools';
import { TauriService } from '../../services/tauri';

const TONE: Record<McpGroup['tone'], { title: string; name: string }> = {
  cyan: { title: 'text-cyan-400', name: 'text-cyan-300' },
  amber: { title: 'text-amber-400', name: 'text-amber-300' },
  emerald: { title: 'text-emerald-400', name: 'text-emerald-300' },
  sky: { title: 'text-sky-400', name: 'text-sky-300' },
  violet: { title: 'text-violet-400', name: 'text-violet-300' },
  rose: { title: 'text-rose-400', name: 'text-rose-300' },
  slate: { title: 'text-slate-300', name: 'text-slate-200' },
};

/** Settings > MCP: the tools and resources the server offers, by group, from mcpTools.ts. */
export const McpCatalog: React.FC = () => {
  const { t } = useTranslation();
  // Each tool's description, as the server's tools/list gives it (English).
  const [described, setDescribed] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    void TauriService.mcpToolList().then((list) => {
      if (live) setDescribed(Object.fromEntries(list.map((tool) => [tool.name, tool.description])));
    });
    return () => {
      live = false;
    };
  }, []);
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="lg:col-span-2 pz-panel pz-surface-glass p-4 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-800">
          <h4 className="pz-label text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
            <Code2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            {t('settings.mcp.toolsTitle', { n: mcpToolCount() })}
          </h4>
          <span className="text-[10px] font-mono text-emerald-400 font-bold bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800">tools/call</span>
        </div>
        <p className="pz-quiet text-[10px] text-slate-400">{t('settings.mcp.toolsBlurb')}</p>
        {Object.keys(described).length > 0 && <p className="pz-quiet text-[10px] text-slate-500 italic">{t('settings.mcp.descriptionsEnglish')}</p>}
        <div className="space-y-3.5 max-h-[520px] overflow-y-auto pr-1">
          {MCP_GROUPS.map((g) => (
            <div key={g.key} className="space-y-1.5">
              <div>
                <span className={`pz-label text-[10px] font-bold uppercase tracking-wider ${TONE[g.tone].title}`}>
                  {t(`settings.mcp.groups.${g.key}.title`)} · {g.tools.length}
                </span>
                <p className="pz-quiet text-[10px] text-slate-400">{t(`settings.mcp.groups.${g.key}.blurb`)}</p>
              </div>
              <div className="space-y-1 select-text">
                {g.tools.map((name) => (
                  <div key={name} className="flex items-baseline gap-2 min-w-0" title={described[name] || undefined}>
                    <code className={`shrink-0 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 font-mono text-[10px] ${TONE[g.tone].name}`}>
                      {name}
                    </code>
                    {described[name] && <span className="pz-quiet truncate text-[10px] text-slate-400">{descriptionLine(described[name])}</span>}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="pz-panel pz-surface-glass p-4 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-800">
          <h4 className="pz-label text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-violet-400" aria-hidden="true" />
            {t('settings.mcp.resourcesTitle', { n: MCP_RESOURCES.length })}
          </h4>
          <span className="text-[10px] font-mono text-violet-300 font-bold bg-violet-950/60 px-2 py-0.5 rounded border border-violet-800">resources/read</span>
        </div>
        <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1 text-xs">
          {MCP_RESOURCES.map((uri) => (
            <div key={uri} className="pz-card-flat p-2 bg-slate-950 border border-slate-800 space-y-0.5">
              <div className="font-mono text-violet-300 font-bold text-[11px] select-text">{uri}</div>
              <div className="pz-quiet text-[10px] text-slate-400">{t(`settings.mcp.resources.${resourceKey(uri)}`)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
