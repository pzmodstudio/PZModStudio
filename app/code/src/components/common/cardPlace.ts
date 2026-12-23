export type Rect = { x: number; y: number; w: number; h: number };
export type Size = { w: number; h: number };
export type CardSide = 'right' | 'left' | 'below' | 'above' | 'edge';
export interface CardPlace {
  x: number;
  y: number;
  side: CardSide;
}

export const CARD_GAP = 12;
export const CARD_MARGIN = 8;
export const CARD_SIZE: Size = { w: 320, h: 150 };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export const usableArea = (inner: Size, taskbarTop: number, taskbarBottom: number): Rect => ({
  x: 0,
  y: taskbarTop,
  w: inner.w,
  h: Math.max(0, inner.h - taskbarTop - taskbarBottom),
});

export const placeCard = (target: Rect | null, size: Size, area: Rect, gap = CARD_GAP, margin = CARD_MARGIN): CardPlace => {
  const left = area.x + margin;
  const right = area.x + area.w - margin;
  const top = area.y + margin;
  const bottom = area.y + area.h - margin;
  const across = (center: number, len: number, lo: number, hi: number) => Math.round(clamp(center - len / 2, lo, hi - len));
  if (!target) return { x: Math.round(Math.max(left, right - size.w)), y: Math.round(clamp(area.y + (area.h - size.h) / 3, top, bottom - size.h)), side: 'edge' };
  const midX = target.x + target.w / 2;
  const midY = target.y + target.h / 2;
  const rightX = target.x + target.w + gap;
  if (rightX + size.w <= right) return { x: Math.round(rightX), y: across(midY, size.h, top, bottom), side: 'right' };
  const leftX = target.x - gap - size.w;
  if (leftX >= left) return { x: Math.round(leftX), y: across(midY, size.h, top, bottom), side: 'left' };
  const belowY = target.y + target.h + gap;
  if (belowY + size.h <= bottom) return { x: across(midX, size.w, left, right), y: Math.round(belowY), side: 'below' };
  const aboveY = target.y - gap - size.h;
  if (aboveY >= top) return { x: across(midX, size.w, left, right), y: Math.round(aboveY), side: 'above' };
  return { x: Math.round(Math.max(left, right - size.w)), y: across(midY, size.h, top, bottom), side: 'edge' };
};

const BLOCK_START = /^\s*(?:[-*]|\d+[.)])\s+(.*)$/;
const HEADING = /^(#{1,3})\s+(.*)$/;

export interface PageBlock {
  text: string;
  section: number;
}

export const pageBlocks = (body: string): PageBlock[] => {
  const out: PageBlock[] = [];
  let para: string[] = [];
  let section = -1;
  const flush = () => {
    if (para.length) out.push({ text: para.join(' '), section });
    para = [];
  };
  for (const raw of body.replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd();
    const heading = line.match(HEADING);
    const item = line.match(BLOCK_START);
    if (heading) {
      flush();
      if (heading[1].length > 1) section++;
    } else if (item) {
      flush();
      para.push(item[1].trim());
    } else if (line.trim() === '') {
      flush();
    } else if (para.length && /^\s{2,}/.test(raw)) {
      para.push(line.trim());
    } else {
      flush();
      para.push(line.trim());
    }
  }
  flush();
  return out;
};

export const plain = (text: string): string =>
  text
    .replace(/\[([^\]]+)\]\((?:ui|help|wiki|show):[\w.-]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

export const CARD_TEXT_MAX = 300;

export const shorten = (text: string, max = CARD_TEXT_MAX): string => {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const sentence = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  if (sentence > max * 0.4) return cut.slice(0, sentence + 1);
  const word = cut.lastIndexOf(' ');
  return `${cut.slice(0, word > 0 ? word : max).replace(/[,;:\s]+$/, '')}…`;
};

export interface CardText {
  name: string | null;
  text: string | null;
  by: 'link' | 'section' | 'first' | 'none';
}

const NO_TEXT: CardText = { name: null, text: null, by: 'none' };

const isProse = (b: PageBlock) => plain(b.text).length > 0 && !/^\|/.test(b.text);

export const cardText = (body: string | null, id: string | null, section?: number): CardText => {
  if (!body) return NO_TEXT;
  const blocks = pageBlocks(body);
  const mark = id ? `](ui:${id})` : null;
  const linked = mark ? blocks.find((b) => b.text.includes(mark)) : undefined;
  if (linked && id) {
    const name = linked.text.match(new RegExp(`\\[([^\\]]+)\\]\\(ui:${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)`))?.[1] ?? null;
    return { name: name ? plain(name) : null, text: shorten(plain(linked.text)), by: 'link' };
  }
  if (section !== undefined) {
    const inSection = blocks.find((b) => b.section === section && isProse(b));
    if (inSection) return { name: null, text: shorten(plain(inSection.text)), by: 'section' };
  }
  const first = blocks.find(isProse);
  return first ? { name: null, text: shorten(plain(first.text)), by: 'first' } : NO_TEXT;
};

export interface CardQuery {
  keys: string[];
  inHelp?: boolean;
}
export interface CardAnswer {
  key?: string;
}

export const cardAnchor = (q: CardQuery, answer: CardAnswer): string | null => {
  if (q.inHelp) return null;
  return answer.key ?? q.keys[0] ?? null;
};
