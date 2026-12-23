import type { GameMemory } from '../types';

export type MemoryAdvice = 'windows' | 'ranOut' | null;

export const memoryAdvice = (mem: Pick<GameMemory, 'out_of_memory' | 'windows_low_memory'>): MemoryAdvice =>
  mem.windows_low_memory.length > 0 ? 'windows' : mem.out_of_memory.length > 0 ? 'ranOut' : null;
