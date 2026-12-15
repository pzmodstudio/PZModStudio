export type InitPhase = 'start' | 'paths' | 'profiles' | 'mods' | 'opening' | 'ready';

const SPANS: Record<InitPhase, [number, number]> = {
  start: [0, 0],
  paths: [0, 4],
  profiles: [4, 10],
  mods: [10, 92],
  opening: [92, 99],
  ready: [100, 100],
};

export const ROLL_SIZE = 5;

export interface ScanTick {
  done: number;
  total: number;
  names: string[];
}

export interface RolledName {
  id: number;
  name: string;
}

export const phaseProgress = (phase: InitPhase, done = 0, total = 0): number => {
  const [from, to] = SPANS[phase];
  const part = total > 0 ? Math.min(1, Math.max(0, done / total)) : 0;
  return from + (to - from) * part;
};

export const advance = (shown: number, next: number): number => Math.min(100, Math.max(shown, next));

export const rollNames = (list: RolledName[], names: string[], nextId: number, keep = ROLL_SIZE): RolledName[] => {
  const added = names.slice(-keep).map((name, i) => ({ id: nextId + i, name }));
  return [...list, ...added].slice(-keep);
};
