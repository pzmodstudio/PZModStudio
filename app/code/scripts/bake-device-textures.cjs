#!/usr/bin/env node
// Bakes the device frames' materials (src/theme/deviceTextures.css): small seamless SVG tiles
// taken from the theme kits' materials (private/design/asset-kit, kit v3: Survival's walnut and
// crate boards, Country's painted barn wood, Military's chipped olive plate, Occult's forged iron,
// the burnt parchment's fibres). Static paths only, no live filters: cheap to draw, and the same
// on every PC. Run: node scripts/bake-device-textures.cjs
const fs = require('fs');
const path = require('path');

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const r1 = (n) => Math.round(n * 10) / 10;

/** A grain line across a tile of width w at height y, wobbling, wrapping so the tile repeats. */
const grain = (w, y, amp, steps = 8) => {
  let d = `M0 ${r1(y)}`;
  const phase = rnd() * Math.PI * 2;
  for (let i = 1; i <= steps; i++) {
    const x = (w / steps) * i;
    const yy = y + Math.sin(phase + (i / steps) * Math.PI * 2) * amp;
    d += ` L${r1(x)} ${r1(i === steps ? y : yy)}`;
  }
  return d;
};

const wood = (w, h, base, dark, light, lines, knots = 0) => {
  let s = `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'><rect width='${w}' height='${h}' fill='${base}'/>`;
  for (let i = 0; i < lines; i++) {
    const y = rnd() * h;
    const dk = rnd() < 0.7;
    s += `<path d='${grain(w, y, 1 + rnd() * 3)}' fill='none' stroke='${dk ? dark : light}' stroke-opacity='${r1(0.12 + rnd() * 0.3)}' stroke-width='${r1(0.5 + rnd() * 1.6)}'/>`;
  }
  for (let k = 0; k < knots; k++) {
    const cx = 20 + rnd() * (w - 40);
    const cy = 12 + rnd() * (h - 24);
    for (let ring = 0; ring < 4; ring++) s += `<ellipse cx='${r1(cx)}' cy='${r1(cy)}' rx='${r1(4 + ring * 3.5)}' ry='${r1(1.6 + ring * 1.4)}' fill='none' stroke='${dark}' stroke-opacity='${r1(0.35 - ring * 0.06)}' stroke-width='1'/>`;
  }
  return s;
};

const blob = (cx, cy, r) => {
  const n = 7;
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (0.55 + rnd() * 0.6);
    d += `${i ? 'L' : 'M'}${r1(cx + Math.cos(a) * rr)} ${r1(cy + Math.sin(a) * rr * 0.7)}`;
  }
  return d + 'Z';
};

const out = {};

// Survival: the TV's walnut cabinet (kit v3, sv: walnut).
out.walnut = wood(180, 120, '#4f321c', '#1c0e05', '#8a5c34', 34, 1) + '</svg>';

// Survival: the radio's crate, three weathered pine boards with dark gaps.
{
  let s = wood(200, 90, '#8b6a44', '#3b2412', '#c99a66', 30, 0);
  for (const y of [0, 30, 60]) s += `<rect x='0' y='${y}' width='200' height='1.6' fill='#1c0e05' fill-opacity='.7'/><rect x='0' y='${y + 1.6}' width='200' height='1' fill='#e2b984' fill-opacity='.18'/>`;
  out.crate = s + '</svg>';
}

// Country: barn red over pine, the paint chipped where hands touch it (kit v3, ct).
{
  let s = wood(160, 160, '#c99a66', '#6b4a2c', '#f6d6a2', 22, 0);
  s += `<defs><mask id='m'><rect width='160' height='160' fill='#fff'/>`;
  // Chips run along the grain: long and thin, few and small, worn more near the edges of a board.
  for (let i = 0; i < 12; i++) s += `<ellipse cx='${r1(rnd() * 160)}' cy='${r1(rnd() * 160)}' rx='${r1(2 + rnd() * 7)}' ry='${r1(0.6 + rnd() * 1.6)}' transform='rotate(${r1(rnd() * 8 - 4)})' fill='#000'/>`;
  s += `</mask></defs><g mask='url(#m)'><rect width='160' height='160' fill='#8e2b20'/>`;
  for (let i = 0; i < 14; i++) s += `<path d='${grain(160, rnd() * 160, 2)}' fill='none' stroke='#4e1510' stroke-opacity='.35' stroke-width='${r1(0.6 + rnd())}'/>`;
  out.barn = s + '</g></svg>';
}

// Military: olive plate, sprayed speckle, chips to steel with rust at their edges (kit v3, ml).
{
  let s = `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><rect width='160' height='160' fill='#4b5326'/>`;
  for (let i = 0; i < 140; i++) s += `<circle cx='${r1(rnd() * 160)}' cy='${r1(rnd() * 160)}' r='${r1(0.4 + rnd() * 1.1)}' fill='${rnd() < 0.5 ? '#5d6631' : '#3a4119'}' fill-opacity='.8'/>`;
  for (let i = 0; i < 9; i++) {
    const cx = rnd() * 160;
    const cy = rnd() * 160;
    const r = 2 + rnd() * 6;
    s += `<path d='${blob(cx, cy, r + 1.4)}' fill='#6e3b17' fill-opacity='.55'/><path d='${blob(cx, cy, r)}' fill='#8d8f86'/>`;
  }
  out.olive = s + '</svg>';
}

// Occult: forged iron, hammer marks catching a cold light (kit v3, oc).
{
  let s = `<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><rect width='120' height='120' fill='#2a2531'/>`;
  for (let i = 0; i < 46; i++) {
    const cx = rnd() * 120;
    const cy = rnd() * 120;
    const rx = 4 + rnd() * 7;
    s += `<ellipse cx='${r1(cx)}' cy='${r1(cy)}' rx='${r1(rx)}' ry='${r1(rx * 0.7)}' fill='#000' fill-opacity='.22'/><path d='M${r1(cx - rx * 0.7)} ${r1(cy - rx * 0.3)}q${r1(rx * 0.7)} ${r1(-rx * 0.5)} ${r1(rx * 1.4)} 0' fill='none' stroke='#b9a9d6' stroke-opacity='.16' stroke-width='1'/>`;
  }
  out.iron = s + '</svg>';
}

// Parchment fibres (the Doctor's self-writing sheet).
{
  let s = `<svg xmlns='http://www.w3.org/2000/svg' width='140' height='140'>`;
  for (let i = 0; i < 60; i++) {
    const x = rnd() * 140;
    const y = rnd() * 140;
    const a = rnd() * Math.PI;
    const l = 4 + rnd() * 14;
    s += `<path d='M${r1(x)} ${r1(y)}l${r1(Math.cos(a) * l)} ${r1(Math.sin(a) * l)}' stroke='#6b4a2c' stroke-opacity='${r1(0.08 + rnd() * 0.12)}' stroke-width='.7'/>`;
  }
  for (let i = 0; i < 6; i++) s += `<path d='${blob(rnd() * 140, rnd() * 140, 8 + rnd() * 14)}' fill='#8a5a2c' fill-opacity='.06'/>`;
  out.fibres = s + '</svg>';
}

const url = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/%20/g, ' ').replace(/%3D/g, '=').replace(/%3A/g, ':').replace(/%2F/g, '/')}")`;
let css = `/* Baked by scripts/bake-device-textures.cjs: do not edit by hand. Materials of the device frames. */\n:root {\n`;
for (const [k, v] of Object.entries(out)) css += `  --pz-tex-${k}: ${url(v)};\n`;
css += '}\n';
const file = path.join(__dirname, '..', 'src', 'theme', 'deviceTextures.css');
fs.writeFileSync(file, css);
console.log(`wrote ${file} (${(css.length / 1024).toFixed(1)} KB)`);
