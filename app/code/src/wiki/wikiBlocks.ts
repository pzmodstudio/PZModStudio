export type WikiBlock =
  | { kind: 'code'; language: string; text: string }
  | { kind: 'heading'; level: number; text: string; section?: number }
  | { kind: 'para'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'figure'; id: string; alt: string; caption: string }
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'note'; text: string };

const FIGURE = /^!\[([^\]]*)\]\(img:([\w.-]+)\)\s*$/;
const CAPTION = /^(?:\*([^*].*)\*|_([^_].*)_)\s*$/;
const TABLE_ROW = /^\s*\|/;
const TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const NOTE = /^\s*>\s?(.*)$/;

const cells = (line: string): string[] => {
  const text = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return text.split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, '|').trim());
};

export const parseBlocks = (text: string): WikiBlock[] => {
  const lines = text.replace(/\r/g, '').split('\n');
  const out: WikiBlock[] = [];
  let para: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let section = 0;
  const flush = () => {
    if (para.length) {
      out.push({ kind: 'para', text: para.join(' ') });
      para = [];
    }
    if (list) {
      out.push({ kind: 'list', ordered: list.ordered, items: list.items });
      list = null;
    }
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();
    const fence = line.match(/^```([a-zA-Z0-9_.+-]*)$/);
    if (fence) {
      flush();
      const start = ++i;
      while (i < lines.length && lines[i].trimEnd() !== '```') i++;
      out.push({ kind: 'code', language: fence[1], text: lines.slice(start, i).join('\n') });
      continue;
    }
    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    const bullet = line.match(/^\s*[-*]\s+(.*)$/);
    const numbered = line.match(/^\s*\d+[.)]\s+(.*)$/);
    const figure = line.match(FIGURE);
    const note = line.match(NOTE);
    if (heading) {
      flush();
      const level = heading[1].length;
      out.push({ kind: 'heading', level, text: heading[2], section: level > 1 ? section++ : undefined });
    } else if (figure) {
      flush();
      let j = i + 1;
      while (j < lines.length && lines[j].trim() === '') j++;
      const cap = j < lines.length ? lines[j].trim().match(CAPTION) : null;
      out.push({ kind: 'figure', id: figure[2], alt: figure[1], caption: cap ? (cap[1] ?? cap[2]) : '' });
      if (cap) i = j;
    } else if (TABLE_ROW.test(line) && i + 1 < lines.length && TABLE_RULE.test(lines[i + 1])) {
      flush();
      const head = cells(line);
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length && TABLE_ROW.test(lines[j])) rows.push(cells(lines[j++]));
      out.push({ kind: 'table', head, rows });
      i = j - 1;
    } else if (note) {
      flush();
      const last = out[out.length - 1];
      if (last && last.kind === 'note' && i > 0 && NOTE.test(lines[i - 1])) last.text += ' ' + note[1].trim();
      else out.push({ kind: 'note', text: note[1].trim() });
    } else if (bullet || numbered) {
      const ordered = !bullet;
      if (para.length || (list && list.ordered !== ordered)) flush();
      if (!list) list = { ordered, items: [] };
      list.items.push((bullet ?? numbered)![1]);
    } else if (line.trim() === '') {
      flush();
    } else if (list && /^\s{2,}/.test(line)) {
      list.items[list.items.length - 1] += ' ' + line.trim();
    } else {
      if (list) flush();
      para.push(line.trim());
    }
  }
  flush();
  return out;
};
