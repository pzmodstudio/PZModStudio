export const keepListener = (subscription: Promise<() => void>): (() => void) => {
  let stop: (() => void) | null = null;
  let cancelled = false;
  void subscription.then((unlisten) => {
    if (cancelled) unlisten();
    else stop = unlisten;
  });
  return () => {
    cancelled = true;
    stop?.();
    stop = null;
  };
};
