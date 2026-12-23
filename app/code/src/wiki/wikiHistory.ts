export interface WikiStop {
  page: string;
  section?: number;
  scrollTop: number;
}

export interface WikiHistory {
  stack: WikiStop[];
  index: number;
}

export const WIKI_HISTORY_MAX = 60;

export const startHistory = (page: string): WikiHistory => ({ stack: [{ page, scrollTop: 0 }], index: 0 });

export const currentStop = (h: WikiHistory): WikiStop => h.stack[h.index];

export const canBack = (h: WikiHistory): boolean => h.index > 0;
export const canForward = (h: WikiHistory): boolean => h.index < h.stack.length - 1;

const remember = (h: WikiHistory, scrollTop: number): WikiStop[] => h.stack.map((s, i) => (i === h.index ? { ...s, scrollTop } : s));

export const pushStop = (h: WikiHistory, page: string, section: number | undefined, scrollTop: number): WikiHistory => {
  const here = currentStop(h);
  if (here.page === page && here.section === section) return { stack: remember(h, scrollTop), index: h.index };
  const kept = remember(h, scrollTop).slice(0, h.index + 1);
  const next: WikiStop = section === undefined ? { page, scrollTop: 0 } : { page, section, scrollTop: 0 };
  const stack = [...kept, next].slice(-WIKI_HISTORY_MAX);
  return { stack, index: stack.length - 1 };
};

export interface Moved {
  history: WikiHistory;
  stop: WikiStop;
}

const moveTo = (h: WikiHistory, index: number, scrollTop: number): Moved => {
  const stack = remember(h, scrollTop);
  return { history: { stack, index }, stop: stack[index] };
};

export const goBack = (h: WikiHistory, scrollTop: number): Moved | null => (canBack(h) ? moveTo(h, h.index - 1, scrollTop) : null);
export const goForward = (h: WikiHistory, scrollTop: number): Moved | null => (canForward(h) ? moveTo(h, h.index + 1, scrollTop) : null);
