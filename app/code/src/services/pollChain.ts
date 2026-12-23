export const chainedPoll = (look: () => Promise<unknown>, everyMs: number): (() => void) => {
  let timer: number | undefined;
  let stopped = false;
  let looking = false;

  const next = () => {
    window.clearTimeout(timer);
    if (!stopped && !document.hidden) timer = window.setTimeout(round, everyMs);
  };

  const round = async () => {
    if (looking) return;
    looking = true;
    window.clearTimeout(timer);
    try {
      await look();
    } catch {
      return;
    } finally {
      looking = false;
      next();
    }
  };

  const onVisibility = () => {
    if (document.hidden) window.clearTimeout(timer);
    else void round();
  };

  document.addEventListener('visibilitychange', onVisibility);
  next();
  return () => {
    stopped = true;
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisibility);
  };
};
