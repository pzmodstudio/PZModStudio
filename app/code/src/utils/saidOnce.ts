const FOLDER_ERROR = /^zomboid_(missing|not_chosen):/;

export const isFolderError = (err: unknown): boolean => FOLDER_ERROR.test(String(err ?? '').replace(/^Error:\s*/i, '').trim());

export interface SaidOnce {
  first: (text: string) => boolean;
  reset: () => void;
}

export const saidOnce = (): SaidOnce => {
  let last: string | null = null;
  return {
    first: (text) => {
      if (last === text) return false;
      last = text;
      return true;
    },
    reset: () => {
      last = null;
    },
  };
};

export interface Note {
  ok: boolean;
  text: string;
}

export const calmNote = (prev: Note | null, next: Note): Note => (prev && prev.ok === next.ok && prev.text === next.text ? prev : next);
