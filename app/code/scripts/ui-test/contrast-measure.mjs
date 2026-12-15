export const HIDE_TEXT = '*,*::before,*::after{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important;transition:none!important}svg{visibility:hidden!important}';

export const collectTexts = () => {
  const vw = innerWidth;
  const vh = innerHeight;
  const out = [];
  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const isHidden = (el) => el.closest('.pz-backdrop,[data-object="loading"],script,style,noscript,template,[hidden]');
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.nodeValue.replace(/\s+/g, ' ').trim();
    if (text.length < 1 || !/[\p{L}\p{N}]/u.test(text)) continue;
    const el = n.parentElement;
    if (!el || seen.has(el) || isHidden(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const rects = [...range.getClientRects()].filter((r) => r.width > 2 && r.height > 4 && r.right > 0 && r.bottom > 0 && r.left < vw && r.top < vh);
    if (!rects.length) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility !== 'visible') continue;
    let op = 1;
    for (let a = el; a; a = a.parentElement) op *= Number(getComputedStyle(a).opacity);
    if (op < 0.08) continue;
    let moving = false;
    for (let a = el, k = 0; a && k < 5; a = a.parentElement, k++) if (a.getAnimations().some((x) => x.playState === 'running' && x.effect?.getComputedTiming().iterations !== Infinity)) moving = true;
    if (moving) continue;
    const r = rects[0];
    const cx = Math.min(vw - 1, Math.max(0, r.left + r.width / 2));
    const cy = Math.min(vh - 1, Math.max(0, r.top + r.height / 2));
    const hit = document.elementFromPoint(cx, cy);
    if (!hit || !(hit === el || el.contains(hit) || hit.contains(el))) continue;
    seen.add(el);
    const id = out.length;
    const disabled = !!el.closest('button:disabled,[aria-disabled="true"],fieldset:disabled,input:disabled,select:disabled');
    const size = parseFloat(cs.fontSize);
    const weight = Number(cs.fontWeight) || 400;
    const path = [];
    for (let a = el; a && a !== document.body && path.length < 6; a = a.parentElement) {
      const roles = [...a.classList].filter((c) => /^(pz-|hub-|text-|bg-)/.test(c)).slice(0, 6).join('.');
      const attrs = ['data-object', 'data-part', 'data-card', 'data-severity', 'data-room', 'role'].map((k) => (a.hasAttribute(k) ? `[${k}=${a.getAttribute(k)}]` : '')).join('');
      path.push(`${a.tagName.toLowerCase()}${roles ? '.' + roles : ''}${attrs}`);
    }
    out.push({
      id,
      text: text.slice(0, 60),
      color: cs.webkitTextFillColor && cs.webkitTextFillColor !== cs.color && !/rgba\(0, 0, 0, 0\)/.test(cs.webkitTextFillColor) ? cs.webkitTextFillColor : cs.color,
      opacity: op,
      face: cs.getPropertyValue('--sv-face').trim(),
      size,
      weight,
      large: size >= 24 || (size >= 18.66 && weight >= 700),
      disabled,
      rects: rects.slice(0, 3).map((q) => [q.left, q.top, q.width, q.height]),
      path: path.join(' < '),
    });
  }
  return out;
};

export const scoreTexts = async ([png, items]) => {
  const img = new Image();
  img.src = `data:image/png;base64,${png}`;
  await img.decode();
  const cv = document.createElement('canvas');
  cv.width = img.width;
  cv.height = img.height;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const px = ctx.getImageData(0, 0, cv.width, cv.height).data;
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  probe.canvas.width = probe.canvas.height = 1;
  const parse = (c) => {
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = '#000';
    probe.fillStyle = c;
    probe.fillRect(0, 0, 1, 1);
    const d = probe.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  };
  const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const results = [];
  for (const it of items) {
    const samples = [];
    for (const [x, y, w, h] of it.rects)
      for (let i = 1; i < 8; i++)
        for (let j = 1; j < 4; j++) {
          const sx = Math.min(cv.width - 1, Math.max(0, Math.round(x + (w * i) / 8)));
          const sy = Math.min(cv.height - 1, Math.max(0, Math.round(y + (h * j) / 4)));
          const k = (sy * cv.width + sx) * 4;
          samples.push([px[k], px[k + 1], px[k + 2]]);
        }
    if (!samples.length) continue;
    const bg = [0, 1, 2].map((c) => samples.reduce((s, p) => s + p[c], 0) / samples.length);
    const declared = it.face ? parse(it.face) : null;
    const fgRaw = parse(it.color);
    const a = fgRaw[3] * it.opacity;
    const fg = [0, 1, 2].map((c) => fgRaw[c] * a + bg[c] * (1 - a));
    const sorted = samples.map((p) => ratio(fg, p)).sort((p, q) => p - q);
    const r = sorted[Math.floor(sorted.length / 2)];
    const need = it.large || it.disabled ? 3 : 4.5;
    results.push({ ...it, rects: undefined, fg: hex(fg), bg: hex(bg), declared: declared ? hex(declared) : '', ratio: Math.round(r * 100) / 100, need, fail: r < need });
  }
  return results;
};
