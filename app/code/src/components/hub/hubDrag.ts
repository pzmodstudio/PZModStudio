export type Box = { left: number; top: number; width: number; height: number };
export type Positions = Record<string, Box>;
export type Canvas = { width: number; boxes: Positions };

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(n, high));
const bottom = (r: Box) => r.top + r.height;
export const extent = (boxes: Positions) => Math.max(0, ...Object.values(boxes).map(bottom));
const overlaps = (a: Box, b: Box) =>
  a.left < b.left + b.width + 8 && b.left < a.left + a.width + 8 && a.top < bottom(b) + 8 && b.top < bottom(a) + 8;

export function placeOne(boxes: Positions, id: string, target: Box): Positions | undefined {
  if (Object.entries(boxes).some(([other, box]) => other !== id && overlaps(target, box))) return;
  return { ...boxes, [id]: target };
}

export function fitBelow(boxes: Positions, id: string, target: Box): Box {
  const r = { ...target };
  for (const [other, box] of Object.entries(boxes).sort(([, a], [, b]) => a.top - b.top)) {
    if (other !== id && overlaps(r, box)) r.top = bottom(box) + 16;
  }
  return r;
}

function settle(boxes: Positions): Positions {
  const out: Positions = {};
  for (const [id, box] of Object.entries(boxes).sort(([, x], [, y]) => x.top - y.top)) {
    out[id] = fitBelow(out, id, box);
  }
  return out;
}

export function project(canvas: Canvas | undefined, ids: string[], width: number): Positions {
  if (!canvas || !width) return {};
  const boxes: Positions = {};
  const scale = (width + 16) / (canvas.width + 16);
  for (const id of ids) {
    const r = canvas.boxes[id];
    if (!r) continue;
    if (scale === 1) { boxes[id] = r; continue; }
    const w = clamp((r.width + 16) * scale - 16, Math.min(width, 240), width);
    boxes[id] = { ...r, width: w, left: clamp(r.left * scale, 0, width - w) };
  }
  return settle(boxes);
}

export function adjust(box: Box, edge: string, dx: number, dy: number, width: number, precise = false): Box {
  const snap = (v: number) => precise ? Math.round(v) : Math.round(v / 4) * 4;
  const min = Math.min(240, width);
  const right = box.left + box.width;
  const end = bottom(box);
  if (!edge) return {
    ...box, left: clamp(dx ? snap(box.left + dx) : box.left, 0, width - box.width),
    top: clamp(dy ? snap(box.top + dy) : box.top, 0, 50000),
  };
  const left = edge.includes('w') ? clamp(snap(box.left + dx), 0, right - min) : box.left;
  const top = edge.includes('n') ? clamp(snap(box.top + dy), Math.max(0, end - 3000), end - 120) : box.top;
  const x = edge.includes('e') ? clamp(snap(right + dx), left + min, width) : right;
  const y = edge.includes('s') ? clamp(snap(end + dy), top + 120, top + 3000) : end;
  return { left, top, width: x - left, height: y - top };
}
