import { localStore } from './localStore';

export const parseStartupFilm = (raw: string | null): boolean => raw === 'true';

export const startupFilmStore = localStore<boolean>('pz.startupFilm', parseStartupFilm, (v) => !v);
