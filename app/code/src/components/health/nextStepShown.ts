import { createContext } from 'react';

export interface NextStepShown {
  act: boolean;
  hunt: boolean;
  onOutOfIdeas: (out: boolean) => void;
}

export const NextStepShows = createContext<NextStepShown>({ act: false, hunt: false, onOutOfIdeas: () => undefined });
