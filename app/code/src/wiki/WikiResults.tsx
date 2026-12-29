import React, { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { MousePointerClick } from 'lucide-react';
import { useUiMode } from '../hooks/useUiMode';
import { settingSpots } from '../components/quick/quickEntries';
import { groupWikiHits, searchWiki } from './wikiSearch';
import { wikiPages } from './wikiPages';
import { learnSearch, readLearn } from './wikiLearn';
import { openWikiPage } from './wikiEvents';
import { runShowMe } from './showMe';

export const WikiResults: React.FC<{ query: string; lang: string; onPicked: () => void }> = ({ query, lang, onPicked }) => {
  const { t } = useTranslation();
  const [uiMode] = useUiMode();
  const settings = useMemo(() => settingSpots(t, uiMode === 'simple'), [t, uiMode]);
  const pages = useMemo(() => wikiPages(lang), [lang]);
  const hits = useMemo(() => searchWiki(pages, settings, query, lang, readLearn()), [pages, settings, query, lang]);
  const groups = groupWikiHits(hits);

  useEffect(() => {
    const timer = window.setTimeout(() => learnSearch(query, hits.length), 1500);
    return () => window.clearTimeout(timer);
  }, [query, hits.length]);

  if (!groups.length) return <p role="status" className="pz-wiki-note pz-quiet text-[12px] text-slate-400">{t('wiki.noResults')}</p>;
  return (
    <div className="flex flex-col gap-3">
      {groups.map(({ group, hits }) => (
        <section key={group} className="pz-wiki-group flex flex-col gap-1">
          <h3 className="pz-label text-[11px] font-bold uppercase tracking-wide text-slate-400">{t(group === 'settings' ? 'wiki.group.settings' : `wiki.shelf.${group}`)} <span className="pz-wiki-count">{hits.length}</span></h3>
          <ul className="pz-wiki-tiles">
            {hits.map((h) => (
              <li key={h.key} className="pz-list-row flex items-center gap-2 text-[12.5px]">
                <button
                  type="button"
                  className="flex-1 min-w-0 text-left text-sky-300 hover:text-sky-200 cursor-pointer"
                  onClick={() => {
                    onPicked();
                    if (group === 'settings') void runShowMe(`spot.${h.key}`);
                    else openWikiPage(h.key, h.section);
                  }}
                >
                  <span className="underline">{h.title}</span>
                  {h.sub && <span className="pz-quiet block text-[11px] text-slate-400">{h.sub}</span>}
                </button>
                {group === 'settings' && (
                  <button type="button" data-tone="look" onClick={() => (onPicked(), void runShowMe(`spot.${h.key}`))} className="pz-btn pz-btn-quiet inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-sky-700 text-sky-300 hover:text-sky-200 text-[11px] cursor-pointer">
                    <MousePointerClick className="w-3 h-3" aria-hidden="true" />
                    {t('wiki.showMe')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};
