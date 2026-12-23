export const PEAK_LIMIT_MS = 8000;

export interface LimitedCheck<T> {
  result: T;
  timedOut: boolean;
}

const TIMED_OUT = Symbol('timed-out');

const within = async <T>(check: () => Promise<T>, limitMs: number): Promise<T | typeof TIMED_OUT> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clock = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), limitMs);
  });
  try {
    return await Promise.race([check(), clock]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
};

export const checkWithin = async <T>(withPeak: () => Promise<T>, withoutPeak: () => Promise<T>, limitMs: number = PEAK_LIMIT_MS): Promise<LimitedCheck<T | null>> => {
  const first = await within(withPeak, limitMs);
  if (first !== TIMED_OUT) return { result: first, timedOut: false };
  const second = await within(withoutPeak, limitMs);
  return { result: second === TIMED_OUT ? null : second, timedOut: true };
};

export const runOnce = async (flag: { current: boolean }, work: () => unknown): Promise<boolean> => {
  if (flag.current) return false;
  flag.current = true;
  try {
    await work();
  } finally {
    flag.current = false;
  }
  return true;
};
