import { describe, expect, it } from 'vitest';
import { allWikiPages } from './wikiPages';
import { wikiImageIds, wikiImageUrl } from './wikiImages';
import { PAGE_IMAGE_BYTES, STILL_BYTES, STILL_WIDTH, WIKI_IMAGE_BYTES, checkPage, webpWidth } from './wikiTemplate';

const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as {
  existsSync: (u: URL) => boolean;
  readdirSync: (u: URL, o: { recursive: true }) => string[];
  readFileSync: (u: URL) => Uint8Array;
};

const STRICT = import.meta.env.VITE_WIKI_STRICT === '1';
const IMG = new URL('../../../../docs/app/img/', import.meta.url);
const stills = (): { rel: string; bytes: Uint8Array }[] =>
  fs.existsSync(IMG)
    ? fs
        .readdirSync(IMG, { recursive: true })
        .map((f) => f.replace(/\\/g, '/'))
        .filter((f) => /\.webp$/.test(f))
        .map((rel) => ({ rel, bytes: fs.readFileSync(new URL(rel, IMG)) }))
    : [];

const report = (what: string, problems: string[]) => {
  if (STRICT) expect(problems, what).toEqual([]);
  else if (problems.length) console.warn(`wiki template (${what}): ${problems.length} to fix\n${problems.slice(0, 10).join('\n')}`);
};

describe('the page template checker', () => {
  const good = '# T\n\nA lead.\n\n![alt](img:a)\n*Caption.*\n\n## One\n\nWords here.';

  it('accepts a page that follows the template', () => {
    expect(checkPage(good)).toEqual([]);
  });

  it('flags a missing lead', () => {
    expect(checkPage('# T\n\n## One\n\ntext')).toEqual(['no lead paragraph under the title']);
  });

  it('flags a section over the word limit', () => {
    const long = Array.from({ length: 160 }, () => 'word').join(' ');
    expect(checkPage(`# T\n\nLead.\n\n## Big\n\n${long}`)).toEqual(['section "Big" has 160 words']);
  });

  it('flags a figure without alt, caption or image', () => {
    expect(checkPage('# T\n\nLead.\n\n![](img:a)', { hasImage: () => false })).toEqual(['figure a has no alt text', 'figure a has no caption', 'figure a has no image']);
  });

  it('reads the width of a lossy WebP', () => {
    const b = new Uint8Array(40);
    b.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20], 0);
    b[26] = 0xd0;
    b[27] = 0x02;
    expect(webpWidth(b)).toBe(720);
  });
});

describe('the wiki pages against the template', () => {
  it('follow it (warning only until the pages are brought in line)', () => {
    const problems: string[] = [];
    for (const p of allWikiPages()) {
      const found = checkPage(p.body, { countWords: p.lang !== 'zh-CN', hasImage: (id) => !!wikiImageUrl(id, p.lang) });
      for (const x of found) problems.push(`${p.lang}/${p.id}: ${x}`);
    }
    report('pages', problems);
  });

  it('keep the images inside the size budget', () => {
    const problems: string[] = [];
    const all = stills();
    for (const s of all) {
      if (s.bytes.length > STILL_BYTES) problems.push(`${s.rel} is ${s.bytes.length} bytes`);
      const w = webpWidth(s.bytes);
      if (w === null || w > STILL_WIDTH) problems.push(`${s.rel} is ${w ?? 'not a WebP'} wide`);
    }
    const size = (rel: string) => all.find((s) => s.rel === `${rel}.webp`)?.bytes.length ?? 0;
    for (const p of allWikiPages()) {
      const total = [...p.body.matchAll(/\]\(img:([\w.-]+)\)/g)].reduce((n, m) => n + (size(`${p.lang}/${m[1]}`) || size(m[1])), 0);
      if (total > PAGE_IMAGE_BYTES) problems.push(`${p.lang}/${p.id} images are ${total} bytes`);
    }
    const sum = all.reduce((n, s) => n + s.bytes.length, 0);
    if (sum > WIKI_IMAGE_BYTES) problems.push(`all images are ${sum} bytes`);
    report('images', problems);
    expect(wikiImageIds().length).toBe(all.length);
  });
});
