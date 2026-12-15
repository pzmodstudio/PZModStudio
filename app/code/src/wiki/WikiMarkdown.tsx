import React, { useMemo } from 'react';
import { MousePointerClick } from 'lucide-react';
import { HelpRef } from '../components/common/HelpSpotlight';
import { HelpTerm } from '../components/common/HelpTerm';
import { openWikiPage } from './wikiEvents';
import { runShowMe } from './showMe';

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

export const MiniMarkdown: React.FC<{ text: string; terms?: boolean; page?: string }> = ({ text, terms = false, page }) => {
  const blocks = useMemo(() => {
    const out: React.ReactNode[] = [];
    let para: string[] = [];
    let list: { ordered: boolean; items: string[] } | null = null;
    let section = 0;
    const flush = () => {
      if (para.length) {
        out.push(<p key={out.length} className="pz-body text-[12.5px] leading-relaxed text-slate-300">{inline(para.join(' '), terms)}</p>);
        para = [];
      }
      if (list) {
        const items = list.items.map((it, i) => <li key={i}>{inline(it, terms, page)}</li>);
        out.push(
          list.ordered ? (
            <ol key={out.length} className="pz-body list-decimal pl-5 space-y-1 text-[12.5px] text-slate-300">{items}</ol>
          ) : (
            <ul key={out.length} className="pz-body list-disc pl-5 space-y-1 text-[12.5px] text-slate-300">{items}</ul>
          )
        );
        list = null;
      }
    };
    for (const raw of text.replace(/\r/g, '').split('\n')) {
      const line = raw.trimEnd();
      const heading = line.match(/^(#{1,3})\s+(.*)$/);
      const bullet = line.match(/^\s*[-*]\s+(.*)$/);
      const numbered = line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (heading) {
        flush();
        const level = heading[1].length;
        const cls = level === 1 ? 'text-lg font-bold text-slate-100' : level === 2 ? 'text-sm font-bold text-emerald-300 pt-2' : 'text-[13px] font-bold text-slate-200 pt-1';
        out.push(<div key={out.length} className={cls} data-help-section={level > 1 ? section++ : undefined}>{inline(heading[2], terms, page)}</div>);
      } else if (bullet || numbered) {
        const ordered = !bullet;
        if (para.length || (list && list.ordered !== ordered)) flush();
        if (!list) list = { ordered, items: [] };
        list.items.push((bullet ?? numbered)![1]);
      } else if (line.trim() === '') {
        flush();
      } else if (list && /^\s{2,}/.test(raw)) {
        list.items[list.items.length - 1] += ' ' + line.trim();
      } else {
        if (list) flush();
        para.push(line.trim());
      }
    }
    flush();
    return out;
  }, [text, terms, page]);
  return <div className="space-y-2.5">{blocks}</div>;
};

