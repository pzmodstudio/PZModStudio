import type { SoundKind } from './soundKinds';

type Out = { ac: AudioContext; out: AudioNode; at: number };

const blip = ({ ac, out, at }: Out, f0: number, f1: number, ms: number, type: OscillatorType, peak: number, delay = 0) => {
  const t = at + delay / 1000;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + ms / 1000);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + ms / 1000 + 0.02);
};

const whoosh = ({ ac, out, at }: Out, f0: number, f1: number, ms: number, peak: number) => {
  const len = Math.ceil((ac.sampleRate * ms) / 1000);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const band = ac.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 1.4;
  band.frequency.setValueAtTime(f0, at);
  band.frequency.exponentialRampToValueAtTime(f1, at + ms / 1000);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + (ms / 1000) * 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, at + ms / 1000);
  src.connect(band).connect(g).connect(out);
  src.start(at);
  src.stop(at + ms / 1000 + 0.02);
};

const notes = (o: Out, freqs: number[], ms: number, peak: number, step = 90) =>
  freqs.forEach((f, i) => blip(o, f, f * 0.995, ms, 'sine', peak, i * step));

const click = (o: Out) => {
  blip(o, 1250, 820, 38, 'triangle', 0.5);
  blip(o, 3200, 2400, 14, 'sine', 0.15);
};

const VOICE: Record<SoundKind, (o: Out) => void> = {
  hover: (o) => blip(o, 2100, 1700, 22, 'sine', 0.22),
  click,
  'toggle-on': (o) => blip(o, 900, 1400, 50, 'triangle', 0.45),
  'toggle-off': (o) => blip(o, 1400, 900, 50, 'triangle', 0.4),
  'sub-in': (o) => blip(o, 620, 980, 45, 'sine', 0.4),
  'sub-out': (o) => blip(o, 980, 600, 45, 'sine', 0.4),
  open: (o) => whoosh(o, 500, 2600, 75, 0.5),
  close: (o) => whoosh(o, 2200, 450, 55, 0.35),
  success: (o) => notes(o, [880, 1320], 160, 0.4),
  error: (o) => notes(o, [330, 247], 170, 0.5, 110),
  danger: (o) => blip(o, 190, 70, 78, 'sine', 0.9),
  notify: (o) => notes(o, [1047, 1319, 1568], 220, 0.35, 110),
  'menu-open': (o) => whoosh(o, 700, 2200, 60, 0.4),
  'menu-pick': (o) => blip(o, 1500, 1100, 30, 'triangle', 0.45),
  tab: (o) => blip(o, 1100, 950, 35, 'triangle', 0.4),
  drag: (o) => whoosh(o, 900, 1200, 60, 0.25),
  drop: (o) => blip(o, 500, 260, 60, 'sine', 0.6),
  'dialog-open': (o) => whoosh(o, 400, 1800, 110, 0.4),
  'dialog-close': (o) => whoosh(o, 1800, 400, 90, 0.3),
  'game-start': (o) => notes(o, [523, 659, 784], 260, 0.35, 120),
  'game-closed': (o) => notes(o, [784, 523], 260, 0.3, 140),
  'download-done': (o) => notes(o, [988, 1319], 200, 0.35, 100),
  'key-press': (o) => blip(o, 700, 420, 30, 'square', 0.18),
  'key-select': (o) => {
    blip(o, 700, 420, 30, 'square', 0.18);
    blip(o, 2400, 2400, 40, 'sine', 0.15, 25);
  },
  'slide-on': (o) => whoosh(o, 1500, 3200, 70, 0.35),
  'slide-off': (o) => whoosh(o, 3200, 1500, 70, 0.3),
  scan: (o) => notes(o, [1800, 2400], 50, 0.25, 55),
  'scan-loop': (o) => whoosh(o, 2000, 2400, 300, 0.12),
  'lcd-tick': (o) => blip(o, 3000, 2800, 12, 'square', 0.08),
  tape: (o) => whoosh(o, 3000, 900, 160, 0.3),
  'crt-on': (o) => {
    blip(o, 15000, 15600, 600, 'sine', 0.05);
    whoosh(o, 300, 1500, 180, 0.3);
  },
  'game-crashed': (o) => notes(o, [660, 440, 660, 440], 180, 0.45, 200),
  'stinger-win': (o) => notes(o, [523, 659, 784, 1047], 320, 0.35, 130),
  'stinger-lose': (o) => notes(o, [392, 349, 311, 262], 340, 0.4, 170),
  'stinger-notify': (o) => notes(o, [784, 1175], 360, 0.35, 160),
  'stinger-level-up': (o) => notes(o, [523, 659, 784, 1047, 1319], 260, 0.3, 90),
};

export const synthSound = (kind: SoundKind, ac: AudioContext, out: AudioNode, at: number): void => VOICE[kind]({ ac, out, at });
