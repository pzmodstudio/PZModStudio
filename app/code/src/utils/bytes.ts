const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

export const formatBytes = (bytes: number | null | undefined): string => {
  const total = bytes != null && Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  let value = total;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return unit === 0 ? `${Math.round(total)} B` : `${value.toFixed(1)} ${UNITS[unit]}`;
};
