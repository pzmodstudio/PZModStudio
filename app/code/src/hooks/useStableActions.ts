import { useLayoutEffect, useMemo, useRef } from 'react';

type Actions<T> = { [K in keyof T]: (...args: never[]) => unknown };

export const useStableActions = <T extends Actions<T>>(latest: T): T => {
  const ref = useRef(latest);
  useLayoutEffect(() => {
    ref.current = latest;
  });
  return useMemo(
    () => {
      const keys = Object.keys(latest) as (keyof T)[];
      return Object.fromEntries(keys.map((k) => [k, (...args: never[]) => ref.current[k](...args)])) as T;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
};
