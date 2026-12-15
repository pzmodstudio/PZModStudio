/**
 * Device frames: the cards and windows that show a screen (the Doctor, the console, the MCP
 * server, the live game) dressed as a device of the theme's own world. Survival: a vintage TV in a
 * walnut cabinet, the servers' radio in a wooden crate. Lab (Classic): a riveted steel monitor.
 * Country: a painted-wood table radio. Military: an olive field terminal with a strap. Occult: a
 * crystal mirror, and a self-writing parchment for the Doctor. The beige "old monitor" (crt) stays
 * as a pick in the card's ⋯ menu for whoever wants it.
 */

export type DeviceFrame = 'tv' | 'crate' | 'metal' | 'tableradio' | 'terminal' | 'mirror' | 'parchment';
export const DEVICE_FRAMES: DeviceFrame[] = ['tv', 'crate', 'metal', 'tableradio', 'terminal', 'mirror', 'parchment'];

/** What a card is, as a device: a screen, a radio (servers), or the Doctor. */
export type DeviceRole = 'screen' | 'radio' | 'doctor';

/** The kits' five looks. The app's themes today: Survival, and Classic (the Lab kit's metal). */
export type LookFamily = 'survival' | 'lab' | 'country' | 'military' | 'occult';
const FAMILY: Record<string, LookFamily> = {
  survival: 'survival',
  classic: 'lab',
  lab: 'lab',
  country: 'country',
  military: 'military',
  occult: 'occult',
};
export const familyOf = (theme: string): LookFamily => FAMILY[theme] ?? 'lab';

/** Each look's default device per role ('' = the theme's plain panel). */
export const DEVICE_DEFAULTS: Record<LookFamily, Record<DeviceRole, DeviceFrame | ''>> = {
  survival: { screen: 'tv', doctor: 'tv', radio: 'crate' },
  lab: { screen: 'metal', doctor: 'metal', radio: '' },
  country: { screen: 'tableradio', doctor: 'tableradio', radio: 'tableradio' },
  military: { screen: 'terminal', doctor: 'terminal', radio: 'terminal' },
  occult: { screen: 'mirror', doctor: 'parchment', radio: 'mirror' },
};

export const deviceFrameFor = (theme: string, role: DeviceRole): DeviceFrame | '' => DEVICE_DEFAULTS[familyOf(theme)][role];

/**
 * Each device's text area: its colour, the body text on it and the quieter text (labels, times).
 * Cards get them inline (`deviceVars`); the test keeps every pair at AA (4.5:1) or more.
 */
export const DEVICE_SCREEN: Record<DeviceFrame, { bg: string; ink: string; quiet: string; light?: boolean }> = {
  tv: { bg: '#120c06', ink: '#ffd894', quiet: '#d9ad62' },
  crate: { bg: '#191a10', ink: '#ece3c4', quiet: '#c2b78f' },
  metal: { bg: '#0a1a1c', ink: '#a8f3e6', quiet: '#6fc9b9' },
  tableradio: { bg: '#efe2c2', ink: '#3a2414', quiet: '#5c3f22', light: true },
  terminal: { bg: '#141a0c', ink: '#d6dfa8', quiet: '#a9b67a' },
  mirror: { bg: '#170f24', ink: '#e6dcff', quiet: '#b7a6e0' },
  parchment: { bg: '#e9d9b0', ink: '#3b2412', quiet: '#573a1f', light: true },
};

/** The text colours a device card is drawn with (inline, so the CSS never drifts from the tested table). */
export const deviceVars = (f: DeviceFrame): Record<'--dv-ink' | '--dv-quiet', string> => ({ '--dv-ink': DEVICE_SCREEN[f].ink, '--dv-quiet': DEVICE_SCREEN[f].quiet });

/** Light faces are drawn with the dark ink palette and never thinner than this (text must read). */
export const LIGHT_FACE_MIN_ALPHA = 0.85;
export const isLightDevice = (f: string): boolean => (DEVICE_SCREEN as Record<string, { light?: boolean }>)[f]?.light === true;
export const isDeviceFrame = (f: string): f is DeviceFrame => (DEVICE_FRAMES as string[]).includes(f);

/**
 * Every frame a Hub card can be drawn in, by the name a kit replaces it by: the card carries
 * `.pz-device-frame` and `data-device="<name>"`. A kit with `devices/<name>.svg|png` in its folder
 * (or "devices" in its roles.json) draws that frame in its kit.css; the Studio's own drawing (hub.css,
 * devices.css) steps aside for it (html[data-kit-devices~="<name>"], html[data-kit-roles~="devices"]).
 * The plain glass panel is no device (a kit draws it as the panel role). Names never change.
 */
export const HUB_DEVICES = ['paper', 'folder', 'clip', 'tv', 'crate', 'metal', 'tableradio', 'terminal', 'mirror', 'parchment', 'crt', 'radio'] as const;
export type HubDevice = (typeof HUB_DEVICES)[number];
export const isHubDevice = (f: string): f is HubDevice => (HUB_DEVICES as readonly string[]).includes(f);
