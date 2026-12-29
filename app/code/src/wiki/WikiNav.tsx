import React from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, ChevronRight, Gamepad2, Layers, Monitor, Search, Wrench, X } from 'lucide-react';
import { PARTS, Part, wikiPage, wikiPages } from './wikiPages';
import { openWikiPage } from './wikiEvents';
import { crumbs, shelfPart } from './wikiCrumbs';

export const shelfOf = shelfPart;

const link = 'text-sky-300 hover:text-sky-200 cursor-pointer';

const shelfIcons = { studio: Layers, game: Gamepad2, modding: Wrench };

type TopProps = {
  currentScreen: string;
  page: string;
  lang: string;
  search: string;
  onSearch: (q: string) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
  titleOf: (page: string) => string | null;
};

export const WikiTop: React.FC<TopProps> = ({ currentScreen, page, lang, search, onSearch, inputRef, titleOf }) => {
  const { t } = useTranslation();
  const p = wikiPage(page, lang);
  const shelf = shelfOf(page) ?? p?.part ?? null;
  const trail = crumbs(page, lang, search.trim() !== '', { root: t('wiki.title'), search: t('wiki.crumbSearch'), shelf: (part) => t(`wiki.shelf.${part}`), title: titleOf });
  return (
    <div className="flex flex-col gap-2">
      <div className="pz-wiki-search flex items-center gap-2">
        <label className="pz-input min-w-0 flex-1 flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1">
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            data-own-find-input
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && search && (e.stopPropagation(), onSearch(''))}
            placeholder={t('wiki.search')}
            aria-label={t('wiki.search')}
            className="flex-1 min-w-0 bg-transparent text-[12px] text-slate-200 outline-none"
          />
        </label>
        {search && <button type="button" data-tone="neutral" title={t('modList.clearSearch') + ' (Esc)'} aria-label={t('modList.clearSearch') + ' (Esc)'} className="pz-btn pz-btn-icon pz-wiki-btn" onClick={() => { onSearch(''); inputRef.current?.focus(); }}>
          <X className="w-4 h-4" aria-hidden="true" />
        </button>}
        {page !== currentScreen && <button type="button" data-tone="look" className="pz-btn pz-btn-quiet inline-flex items-center gap-1 text-[11px] py-1 px-2" title={t('help.thisScreen')} aria-label={t('help.thisScreen')} onClick={() => { onSearch(''); openWikiPage(currentScreen); }}>
          <Monitor className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /><span>{t('help.thisScreen')}</span>
        </button>}
      </div>
      <div className="pz-tabs pz-wiki-tabs text-[11px]" role="tablist" aria-label={t('wiki.title')}>
        {PARTS.map((part) => {
          const Icon = shelfIcons[part];
          return (
            <button
              key={part}
              type="button"
              role="tab"
              onKeyDown={e => {
                if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
                const here = PARTS.indexOf(part);
                const next = e.key === 'ArrowLeft' ? here - 1 : e.key === 'ArrowRight' ? here + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? PARTS.length - 1 : null;
                if (next === null) return;
                e.preventDefault();
                const tabs = e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role=tab]');
                tabs?.[(next + PARTS.length) % PARTS.length]?.focus();
              }}
              aria-selected={shelf === part}
              onClick={() => (onSearch(''), openWikiPage(`shelf:${part}`))}
              className={`pz-tab px-2 py-0.5 rounded cursor-pointer ${shelf === part ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'}`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />{t(`wiki.shelf.${part}`)}
            </button>
          );
        })}
      </div>
      <nav aria-label={t('wiki.title')} className="pz-quiet pz-wiki-crumbs">
        {trail.map((c, i) => (
          <React.Fragment key={`${c.kind}-${i}`}>
            {i > 0 && <ChevronRight className="w-3 h-3 shrink-0" aria-hidden="true" />}
            {c.kind === 'root' ? (
              <button type="button" onClick={() => c.to && (onSearch(''), openWikiPage(c.to))} className="pz-wiki-crumb pz-wiki-crumbs-root" title={c.label} aria-label={c.label}>
                <BookOpen className="w-3 h-3" aria-hidden="true" />
              </button>
            ) : c.to ? (
              <button type="button" onClick={() => (onSearch(''), openWikiPage(c.to!))} className="pz-wiki-crumb">
                {c.label}
              </button>
            ) : (
              <span className="pz-wiki-crumb" aria-current="page">
                {c.label}
              </span>
            )}
          </React.Fragment>
        ))}
      </nav>
    </div>
  );
};

export const ShelfList: React.FC<{ part: Part; lang: string }> = ({ part, lang }) => {
  const { t } = useTranslation();
  const pages = wikiPages(lang, part);
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-lg font-bold text-slate-100">{t(`wiki.shelf.${part}`)} <span className="pz-wiki-count">{pages.length}</span></h3>
      <ul className="pz-body pz-wiki-tiles text-[12.5px]">
        {pages.map((p) => (
          <li key={p.id}>
            <button type="button" className={`${link} pz-wiki-topic`} onClick={() => openWikiPage(p.id)}>
              <span>{p.title}</span><ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export const SeeAlso: React.FC<{ page: string; lang: string }> = ({ page, lang }) => {
  const { t } = useTranslation();
  const related = (wikiPage(page, lang)?.related ?? []).map((id) => wikiPage(id, lang)).filter((p) => !!p);
  if (!related.length) return null;
  return (
    <div className="pz-wiki-related pz-quiet border-t border-slate-800 pt-3 text-[12px] text-slate-400 flex flex-wrap gap-x-2 gap-y-1">
      <span className="font-bold text-slate-300">{t('wiki.seeAlso')}</span>
      {related.map((p) => (
        <span key={p!.id}>
          <button type="button" className={`${link} underline`} onClick={() => openWikiPage(p!.id)}>
            {p!.title}
          </button>
        </span>
      ))}
    </div>
  );
};
