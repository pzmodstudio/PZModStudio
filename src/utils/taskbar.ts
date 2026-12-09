/** The bar along the window's edge: pins on the left, what is going on (the tray) on the right. */
export const TASKBAR_KEY = 'pz_taskbar';

export interface TaskbarSettings {
  on: boolean;
  position: 'bottom' | 'top';
  /** Out of the way until the pointer reaches its edge; the screens then take its room. */
  autoHide: boolean;
}

export const DEFAULT_TASKBAR: TaskbarSettings = { on: true, position: 'bottom', autoHide: false };

export const parseTaskbar = (raw: string | null | undefined): TaskbarSettings => {
  let data: unknown;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return DEFAULT_TASKBAR;
  const d = data as Record<string, unknown>;
  return { on: d.on !== false, position: d.position === 'top' ? 'top' : 'bottom', autoHide: d.autoHide === true };
};

/** Something the app is doing that takes a while (a copy, a freeze): a later job registry fills these. */
export interface TrayJob {
  id: string;
  title: string;
  /** 0..1; null while the size is not known. */
  progress: number | null;
  detail?: string;
  onOpen?: () => void;
  onCancel?: () => void;
}

export interface TrayInput {
  download: { active: boolean; percent: number | null; done: 'ok' | 'failed' | null; waiting: number } | null;
  game: { running: boolean; build: string | null } | null;
  server: { running: boolean; name: string | null } | null;
  notices: { unread: number; total: number };
  jobs: TrayJob[];
}

export type TraySlot =
  | { kind: 'job'; id: string; job: TrayJob }
  | { kind: 'download'; id: 'download'; progress: number | null; state: 'active' | 'waiting' | 'ok' | 'failed' }
  | { kind: 'server'; id: 'server'; name: string | null }
  | { kind: 'game'; id: 'game'; build: string | null }
  | { kind: 'notices'; id: 'notices'; unread: number };

/** What the tray shows, left to right; only what has something to say. */
export const traySlots = (s: TrayInput): TraySlot[] => {
  const out: TraySlot[] = s.jobs.map((job) => ({ kind: 'job', id: `job:${job.id}`, job }));
  const d = s.download;
  if (d) {
    const state = d.active ? 'active' : d.done === 'failed' ? 'failed' : d.done === 'ok' ? 'ok' : d.waiting > 0 ? 'waiting' : null;
    if (state) out.push({ kind: 'download', id: 'download', progress: d.active ? d.percent : null, state });
  }
  if (s.server?.running) out.push({ kind: 'server', id: 'server', name: s.server.name });
  if (s.game?.running) out.push({ kind: 'game', id: 'game', build: s.game.build });
  if (s.notices.total > 0) out.push({ kind: 'notices', id: 'notices', unread: s.notices.unread });
  return out;
};

/** A download or a job keeps a thin line at the edge while the bar is hidden. */
export const trayBusy = (slots: TraySlot[]): boolean => slots.some((s) => s.kind === 'job' || (s.kind === 'download' && s.state === 'active'));

/** How many pins fit in `avail` px; the rest go under "»" (which takes `more` px). */
export const fitPins = (count: number, avail: number, slot: number, more: number): number => {
  if (count <= 0) return 0;
  if (count * slot <= avail) return count;
  return Math.max(0, Math.min(count - 1, Math.floor((avail - more) / slot)));
};

/** Below this width the tray shows icons only. */
export const TRAY_NARROW_PX = 820;
