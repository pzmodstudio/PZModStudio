import type { ThemeId } from '../../theme/appearance';
import { DeviceFrame, DeviceRole, deviceFrameFor } from '../../theme/deviceFrames';

/** The Hub's levels: Simple, Complete, and Complete with the developer options on. */
export type HubLevel = 'simple' | 'full' | 'dev';

export type CardSize = 's' | 'm' | 'l' | 'xl';
export const CARD_SIZES: CardSize[] = ['s', 'm', 'l', 'xl'];

/**
 * A card's frame: '' is the theme's own panel (glass in Survival, plain in Classic). The devices
 * (theme/deviceFrames) come built from each theme's materials; crt (the beige old monitor) and
 * radio (olive) are the first ones, kept as picks.
 */
export type FrameId = '' | 'paper' | 'folder' | 'clip' | DeviceFrame | 'crt' | 'radio';
export const FRAMES: FrameId[] = ['', 'paper', 'folder', 'clip', 'tv', 'crate', 'metal', 'tableradio', 'terminal', 'mirror', 'parchment', 'crt', 'radio'];

export type WidgetId =
  | 'collection'
  | 'accounts'
  | 'week'
  | 'profiles'
  | 'favorites'
  | 'folders'
  | 'servers'
  | 'doctor'
  | 'live'
  | 'notes'
  | 'calendar'
  | 'calculator'
  | 'mcp'
  | 'console'
  | 'news'
  | 'builds';

export interface WidgetDef {
  id: WidgetId;
  /** Without a profile it shows face down. */
  needsProfile: boolean;
  /** Levels it is on by default; the others offer it under "Add a card". */
  on: HubLevel[];
  /** Levels where it can be added at all. */
  levels: HubLevel[];
  size: Record<'simple' | 'full', CardSize>;
  /** Survival's frame for it; Classic shows plain panels until the player picks one. */
  survivalFrame: FrameId;
  /** A card that shows a screen or a radio: each theme dresses it as its own device. */
  device?: DeviceRole;
}

const ALL: HubLevel[] = ['simple', 'full', 'dev'];
const BIG: HubLevel[] = ['full', 'dev'];

export const WIDGETS: WidgetDef[] = [
  { id: 'collection', needsProfile: false, on: ALL, levels: ALL, size: { simple: 'm', full: 'l' }, survivalFrame: 'folder' },
  { id: 'accounts', needsProfile: false, on: ALL, levels: ALL, size: { simple: 'm', full: 's' }, survivalFrame: 'clip' },
  { id: 'live', needsProfile: false, on: BIG, levels: BIG, size: { simple: 'm', full: 'xl' }, survivalFrame: 'tv', device: 'screen' },
  { id: 'week', needsProfile: true, on: ALL, levels: ALL, size: { simple: 'm', full: 'xl' }, survivalFrame: '' },
  { id: 'profiles', needsProfile: true, on: ALL, levels: ALL, size: { simple: 'm', full: 's' }, survivalFrame: 'folder' },
  { id: 'favorites', needsProfile: true, on: ALL, levels: ALL, size: { simple: 'm', full: 's' }, survivalFrame: '' },
  { id: 'folders', needsProfile: false, on: BIG, levels: ALL, size: { simple: 'm', full: 's' }, survivalFrame: 'paper' },
  { id: 'servers', needsProfile: true, on: BIG, levels: BIG, size: { simple: 'm', full: 's' }, survivalFrame: 'crate', device: 'radio' },
  { id: 'doctor', needsProfile: true, on: BIG, levels: ALL, size: { simple: 'm', full: 's' }, survivalFrame: 'tv', device: 'doctor' },
  { id: 'notes', needsProfile: false, on: BIG, levels: ALL, size: { simple: 'm', full: 's' }, survivalFrame: 'paper' },
  { id: 'calendar', needsProfile: false, on: BIG, levels: ALL, size: { simple: 'm', full: 's' }, survivalFrame: 'clip' },
  { id: 'calculator', needsProfile: false, on: [], levels: ALL, size: { simple: 'm', full: 's' }, survivalFrame: '' },
  { id: 'mcp', needsProfile: false, on: ['dev'], levels: BIG, size: { simple: 'm', full: 'm' }, survivalFrame: 'tv', device: 'screen' },
  { id: 'console', needsProfile: false, on: ['dev'], levels: BIG, size: { simple: 'm', full: 'm' }, survivalFrame: 'tv', device: 'screen' },
  { id: 'news', needsProfile: false, on: BIG, levels: ALL, size: { simple: 'm', full: 'm' }, survivalFrame: 'paper' },
  { id: 'builds', needsProfile: false, on: BIG, levels: ALL, size: { simple: 'm', full: 'm' }, survivalFrame: 'clip' },
];

export const widgetDef = (id: string): WidgetDef | undefined => WIDGETS.find((w) => w.id === id);

/** The frame a card has when the player did not pick one: a device card gets its theme's device. */
export const themeFrame = (def: WidgetDef, theme: ThemeId | string): FrameId =>
  def.device ? deviceFrameFor(theme, def.device) : theme === 'survival' ? def.survivalFrame : '';
