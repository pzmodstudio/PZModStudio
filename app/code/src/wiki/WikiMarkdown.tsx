import { useTranslation } from 'react-i18next';
import React, { useMemo, useState } from 'react';
import { MousePointerClick } from 'lucide-react';
import { HelpRef } from '../components/common/HelpSpotlight';
import { HelpTerm } from '../components/common/HelpTerm';
import { openWikiPage } from './wikiEvents';
import { runShowMe } from './showMe';
import { parseBlocks } from './wikiBlocks';
import { WikiFigure } from './WikiFigure';

const ShowMeButton: React.FC<{ action: string; page?: string; children: React.ReactNode }> = ({ action, page, children }) => (
  <button type="button" data-tone="look" onClick={() => void runShowMe(action, page)} className="pz-btn pz-btn-quiet inline-flex items-center gap-1 px-2 py-0.5 mx-0.5 rounded-full border border-sky-700 text-sky-300 hover:text-sky-200 text-[11px] align-baseline cursor-pointer">
    <MousePointerClick className="w-3 h-3" aria-hidden="true" />
    {children}
  </button>
);

function inline(text: string, terms = false, page?: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /(\[[^\]]+\]\((?:ui|help|wiki|show):[\w.-]+\)|\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const token = m[0];
    const ref = token.match(/^\[([^\]]+)\]\(ui:([\w.-]+)\)$/);
    const link = token.match(/^\[([^\]]+)\]\((?:help|wiki):([\w.-]+)\)$/);
    const show = token.match(/^\[([^\]]+)\]\(show:([\w.-]+)\)$/);
    out.push(
      show ? (
        <ShowMeButton key={m.index} action={show[2]} page={page}>{show[1]}</ShowMeButton>
      ) : link ? (
        <button key={m.index} type="button" onClick={() => openWikiPage(link[2])} className="text-sky-300 hover:text-sky-200 underline cursor-pointer">{link[1]}</button>
      ) : ref ? (
        <HelpRef key={m.index} id={ref[2]}>{ref[1]}</HelpRef>
      ) : token.startsWith('**') ? (
        terms ? <HelpTerm key={m.index} text={token.slice(2, -2)} /> : <b key={m.index} className="text-slate-100">{token.slice(2, -2)}</b>
      ) : (
        <code key={m.index} className="px-1 rounded bg-slate-800 text-emerald-300 text-[0.92em]">{token.slice(1, -1)}</code>
      )
    );
    last = m.index + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const Example = ({ text, language }: { text: string; language: string }) => {
  const { t } = useTranslation();
  const [result, setResult] = useState('copy');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setResult('copied');
    } catch {
      setResult('fallback');
    }
  };
  return <div className="pz-panel min-w-0 overflow-hidden rounded-lg">
    <div className="flex items-center justify-between gap-2 px-3 py-1">
      <span className="text-xs font-mono">{language}</span>
      <button type="button" data-tone="neutral" className="pz-btn text-xs" aria-live="polite" onClick={() => void copy()}>{t(`wikiLab.${result}`)}</button>
    </div>
    <pre className="select-text overflow-auto p-3 text-xs leading-5" dir="ltr"><code>{text}</code></pre>
  </div>;
};

const HEADING_CLASS = ['', 'text-lg font-bold text-slate-100', 'text-sm font-bold text-emerald-300 pt-2', 'text-[13px] font-bold text-slate-200 pt-1'];

export const MiniMarkdown: React.FC<{ text: string; terms?: boolean; page?: string }> = ({ text, terms = false, page }) => {
  const blocks = useMemo(
    () =>
      parseBlocks(text).map((b, key) => {
        switch (b.kind) {
          case 'code':
            return <Example key={b.text + key} text={b.text} language={b.language} />;
          case 'heading':
            return <div key={key} role="heading" aria-level={b.level} className={HEADING_CLASS[b.level]} data-help-section={b.section}>{inline(b.text, terms, page)}</div>;
          case 'para':
            return <p key={key} className="pz-body text-[12.5px] leading-relaxed text-slate-300">{inline(b.text, terms)}</p>;
          case 'list': {
            const items = b.items.map((it, i) => <li key={i}>{inline(it, terms, page)}</li>);
            return b.ordered ? (
              <ol key={key} className="pz-body list-decimal pl-5 space-y-1 text-[12.5px] text-slate-300">{items}</ol>
            ) : (
              <ul key={key} className="pz-body list-disc pl-5 space-y-1 text-[12.5px] text-slate-300">{items}</ul>
            );
          }
          case 'figure':
            return (
              <WikiFigure key={key} id={b.id} alt={b.alt} caption={b.caption}>
                {inline(b.caption, false, page)}
              </WikiFigure>
            );
          case 'table':
            return (
              <div key={key} className="pz-wiki-table-wrap">
                <table className="pz-wiki-table">
                  <thead>
                    <tr>{b.head.map((c, i) => <th key={i}>{inline(c, false, page)}</th>)}</tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, i) => (
                      <tr key={i}>{r.map((c, j) => <td key={j}>{inline(c, terms, page)}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case 'note':
            return <aside key={key} className="pz-wiki-note">{inline(b.text, terms, page)}</aside>;
        }
      }),
    [text, terms, page]
  );
  return <div className="space-y-2.5">{blocks}</div>;
};
