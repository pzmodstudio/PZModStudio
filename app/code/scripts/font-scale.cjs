const SCALE = 'var(--pz-fs,1)';
const SIZE = /(-?\d*\.?\d+(?:px|rem))/;

const scaleSize = (value) => {
  const v = value.trim();
  if (v.includes('--pz-fs') || /^(inherit|initial|unset|revert|smaller|larger)$/.test(v)) return value;
  if (/^(-?\d*\.?\d+(px|rem)|var\(--text-[\w-]+\))$/.test(v)) return `calc(${v} * ${SCALE})`;
  if (/^(calc|clamp|max|min)\(/.test(v) && /(px|rem)/.test(v) && !/(?<!r)em\b|%/.test(v)) return `calc(${v} * ${SCALE})`;
  return value;
};

const scaleFont = (value) => {
  if (value.includes('--pz-fs')) return value;
  return value.replace(SIZE, (m) => `calc(${m} * ${SCALE})`);
};

const scaleFontSizes = (css) =>
  css
    .replace(/(^|[{;\s])font-size\s*:\s*([^;}!]+)/g, (m, pre, v) => `${pre}font-size:${scaleSize(v)}`)
    .replace(/(^|[{;\s])font\s*:\s*([^;}!]+)/g, (m, pre, v) => (SIZE.test(v) ? `${pre}font:${scaleFont(v)}` : m));

const fontScalePlugin = () => ({
  name: 'pz-font-scale',
  transform(code, id) {
    if (!/\.css($|\?)/.test(id) || /[?&](raw|url)\b/.test(id)) return null;
    if (!/font(-size)?\s*:/.test(code)) return null;
    return { code: scaleFontSizes(code), map: null };
  },
});

module.exports = { scaleFontSizes, fontScalePlugin };
