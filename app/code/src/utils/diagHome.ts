export type HomeMode = 'simple' | 'complete' | 'dev';

export type HomeBlock = 'groups' | 'callCount' | 'didItWork' | 'cycles' | 'running' | 'doctor';

export const homeMode = (simple: boolean, dev: boolean): HomeMode => (simple ? 'simple' : dev ? 'dev' : 'complete');

export const homeBlocks = (mode: HomeMode): HomeBlock[] =>
  mode === 'simple' ? ['groups', 'callCount', 'didItWork', 'cycles', 'doctor'] : ['groups', 'didItWork', 'cycles', 'running', 'doctor'];
