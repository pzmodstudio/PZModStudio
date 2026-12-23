import { parseBlocks } from './wikiBlocks';

export const SECTION_WORDS = 150;
export const LEAD_WORDS = 80;
export const STILL_BYTES = 60 * 1024;
export const STILL_WIDTH = 720;
export const PAGE_IMAGE_BYTES = 400 * 1024;
export const WIKI_IMAGE_BYTES = 8 * 1024 * 1024;

const wordsOf = (s: string) => s.split(/\s+/).filter(Boolean).length;

interface CheckOptions {
  countWords?: boolean;
  hasImage?: (id: string) => boolean;
}

export const checkPage = (body: string, { countWords = true, hasImage = () => true }: CheckOptions = {}): string[] => {
  const blocks = parseBlocks(body);
  const problems: string[] = [];
  const first = blocks.findIndex((b) => b.kind === 'heading' && b.level === 1);
  const lead = blocks[first + 1];
  if (!lead || lead.kind !== 'para') problems.push('no lead paragraph under the title');
  else if (countWords && wordsOf(lead.text) > LEAD_WORDS) problems.push(`lead over ${LEAD_WORDS} words`);
  let section = '';
  let words = 0;
  const closeSection = () => {
    if (countWords && words > SECTION_WORDS) problems.push(`section "${section}" has ${words} words`);
    words = 0;
  };
  for (const b of blocks) {
    if (b.kind === 'heading') {
      closeSection();
      section = b.text;
    } else if (b.kind === 'para' || b.kind === 'note') words += wordsOf(b.text);
    else if (b.kind === 'list') words += b.items.reduce((n, it) => n + wordsOf(it), 0);
    else if (b.kind === 'table') words += [b.head, ...b.rows].flat().reduce((n, c) => n + wordsOf(c), 0);
    else if (b.kind === 'figure') {
      if (!b.alt.trim()) problems.push(`figure ${b.id} has no alt text`);
      if (!b.caption.trim()) problems.push(`figure ${b.id} has no caption`);
      if (!hasImage(b.id)) problems.push(`figure ${b.id} has no image`);
    }
  }
  closeSection();
  return problems;
};

export const webpWidth = (b: Uint8Array): number | null => {
  const tag = (at: number) => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);
  if (b.length < 30 || tag(0) !== 'RIFF' || tag(8) !== 'WEBP') return null;
  const kind = tag(12);
  if (kind === 'VP8 ') return (b[26] | (b[27] << 8)) & 0x3fff;
  if (kind === 'VP8L') return 1 + (((b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24)) >>> 0) & 0x3fff);
  if (kind === 'VP8X') return 1 + (b[24] | (b[25] << 8) | (b[26] << 16));
  return null;
};
