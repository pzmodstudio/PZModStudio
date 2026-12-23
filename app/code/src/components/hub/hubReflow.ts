import type { CardSize } from './hubWidgets';

export type Span = 'narrow' | 'wide' | 'full';

const FULL_BOARD: Record<CardSize, Span> = { s: 'narrow', m: 'wide', l: 'wide', xl: 'full' };
const SIMPLE_BOARD: Record<CardSize, Span> = { s: 'narrow', m: 'narrow', l: 'wide', xl: 'wide' };

export const spanOf = (size: CardSize, simple: boolean): Span => (simple ? SIMPLE_BOARD : FULL_BOARD)[size];

const ROOM: Record<Span, number> = { narrow: 1, wide: 2, full: 3 };

export const itemsFor = (base: number, span: Span): number => Math.max(1, Math.round(base)) * ROOM[span];

export const isWide = (span: Span): boolean => span !== 'narrow';

export const widthsFor = (simple: boolean, width: number): CardSize[] =>
  width <= 620 ? ['xl'] : simple || width <= 900 ? ['m', 'xl'] : ['s', 'm', 'l', 'xl'];

export const fitSize = (size: CardSize, widths: CardSize[]): CardSize =>
  widths.includes(size) ? size : size === 's' && widths.includes('m') ? 'm' : 'xl';

export const widthLabel = (size: CardSize): string => ({ s: '⅓', m: '½', l: '⅔', xl: '100%' })[size];

export const fittedSpan = (size: CardSize, widths: CardSize[]): Span =>
  widths.length === 1 ? 'narrow' : spanOf(fitSize(size, widths), widths.length === 2);
