import type { CardSize } from './hubWidgets';

export type Span = 'narrow' | 'wide' | 'full';

const FULL_BOARD: Record<CardSize, Span> = { s: 'narrow', m: 'wide', l: 'wide', xl: 'full' };
const SIMPLE_BOARD: Record<CardSize, Span> = { s: 'narrow', m: 'narrow', l: 'wide', xl: 'wide' };

export const spanOf = (size: CardSize, simple: boolean): Span => (simple ? SIMPLE_BOARD : FULL_BOARD)[size];

const ROOM: Record<Span, number> = { narrow: 1, wide: 2, full: 3 };

export const itemsFor = (base: number, span: Span): number => Math.max(1, Math.round(base)) * ROOM[span];

export const isWide = (span: Span): boolean => span !== 'narrow';
