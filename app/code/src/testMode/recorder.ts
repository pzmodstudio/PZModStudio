import { addCall, addEvent, emptyRecording, Recording, validName } from './recording';

export const SAVE_COMMAND = 'save_ui_recording_cmd';
const AUTOSAVE_MS = 5000;

type AnyInvoke = (cmd: string, args?: never, options?: never) => Promise<unknown>;
type Handler = (event: { payload?: unknown }) => void;
type AnyListen = (event: never, handler: never, options?: never) => Promise<() => void>;

export interface Recorder {
  readonly recording: Recording;
  save: (name?: string) => Promise<string>;
  clear: () => void;
  count: () => number;
  pending: () => number;
}

export const createRecorder = (name: string, saver: (name: string, json: string) => Promise<string>) => {
  let recording = emptyRecording(name);
  let dirty = false;
  let inFlight = 0;
  const changed = () => (dirty = true);

  const wrapInvoke = <F extends AnyInvoke>(real: F): F =>
    (async (cmd: string, args?: never, options?: never) => {
      if (cmd === SAVE_COMMAND) return real(cmd, args, options);
      inFlight++;
      try {
        const result = await real(cmd, args, options);
        if (addCall(recording, cmd, args, { result })) changed();
        return result;
      } catch (error) {
        if (addCall(recording, cmd, args, { error })) changed();
        throw error;
      } finally {
        inFlight--;
      }
    }) as F;

  const wrapListen = <F extends AnyListen>(real: F): F =>
    ((event: string, handler: Handler, options?: never) =>
      real(event as never, ((e: { payload?: unknown }) => {
        addEvent(recording, event, e?.payload);
        changed();
        handler(e);
      }) as never, options)) as unknown as F;

  const save = async (as?: string) => {
    const target = as ?? name;
    if (!validName(target)) throw new Error(`bad recording name: ${target}`);
    dirty = false;
    const language = globalThis.localStorage?.getItem('pz_language') ?? null;
    return saver(target, JSON.stringify({ ...recording, name: target, language }, null, 1));
  };

  const recorder: Recorder = {
    get recording() {
      return recording;
    },
    save,
    clear: () => {
      recording = emptyRecording(name);
    },
    count: () => Object.values(recording.calls).reduce((n, l) => n + l.length, 0),
    pending: () => inFlight,
  };

  const autosave = () =>
    setInterval(() => {
      if (dirty) void save().catch((e) => console.warn('[recorder]', e));
    }, AUTOSAVE_MS);

  return { recorder, wrapInvoke, wrapListen, autosave };
};
