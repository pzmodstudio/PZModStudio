export const LOG_COMMAND = 'log_from_window_cmd';

const QUIET_MS = 30000;
const MAX_KEPT = 200;

export const createFailedCallLog = (write: (line: string) => void, now: () => number = Date.now) => {
  const lastSaid = new Map<string, number>();
  return (command: string, message: string): void => {
    if (command === LOG_COMMAND) return;
    const key = `${command}\n${message}`;
    const at = now();
    const last = lastSaid.get(key);
    if (last !== undefined && at - last < QUIET_MS) return;
    if (lastSaid.size >= MAX_KEPT) lastSaid.clear();
    lastSaid.set(key, at);
    write(`${command} failed: ${message}`);
  };
};
