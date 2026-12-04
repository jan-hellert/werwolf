/* Procedural ambience and cues (Web Audio, no files), ported from the first version.
   Leak rule: nothing here depends on hidden state. The night bed runs unchanged through every step,
   random events (owl) ignore the game, and a role's cue plays in its ghost step as well. */
import type { CueId } from '../engine/types';

export interface Graph {
  ctx: AudioContext;
  out: AudioNode; // effects bus (ducked under the voice)
  verb: AudioNode; // reverb send
  white: AudioBuffer;
  brown: AudioBuffer;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function noiseBuffer(ctx: AudioContext, sec: number, brown: boolean): AudioBuffer {
  const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    } else d[i] = w;
  }

  return b;
}

export function impulse(ctx: AudioContext, sec: number, decay: number): AudioBuffer {
  const len = ctx.sampleRate * sec, b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }

  return b;
}

function osc(g: Graph, type: OscillatorType, f: number, t: number, stop?: number): OscillatorNode {
  const o = g.ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.start(t);
  if (stop) o.stop(stop);

  return o;
}

function env(g: Graph, t: number, peak: number, a: number, hold: number, r: number): GainNode {
  const n = g.ctx.createGain();
  n.gain.setValueAtTime(0.0001, t);
  n.gain.exponentialRampToValueAtTime(peak, t + a);
  n.gain.setValueAtTime(peak, t + a + hold);
  n.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + r);

  return n;
}

function send(g: Graph, node: AudioNode, dest: AudioNode, verb = 0): void {
  node.connect(dest);
  if (verb) {
    const s = g.ctx.createGain();
    s.gain.value = verb;
    node.connect(s);
    s.connect(g.verb);
  }
}

/* ---------- layers: long-running sounds with fade in/out ---------- */

export interface Layer {
  gain: GainNode;
  nodes: AudioScheduledSourceNode[];
  timers: ReturnType<typeof setTimeout>[];
  alive: boolean;
}

export function startLayer(g: Graph, build: (l: Layer, t: number) => void, fade = 2.5): Layer {
  const t = g.ctx.currentTime, gain = g.ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(1, t + fade);
  gain.connect(g.out);
  const l: Layer = { gain, nodes: [], timers: [], alive: true };
  build(l, t);

  return l;
}

export function stopLayer(g: Graph, l: Layer | null, fade = 2): void {
  if (!l || !l.alive) return;
  l.alive = false;
  l.timers.forEach(clearTimeout);
  const p = l.gain.gain, t = g.ctx.currentTime;
  p.cancelScheduledValues(t);
  p.setValueAtTime(Math.max(0.0001, p.value), t);
  p.exponentialRampToValueAtTime(0.0001, t + fade);
  setTimeout(() => {
    l.nodes.forEach(n => { try { n.stop(); } catch { /* already stopped */ } });
    l.gain.disconnect();
  }, fade * 1000 + 300);
}

function every(g: Graph, l: Layer, min: number, max: number, fn: (t: number) => void, now = false): void {
  const go = () => {
    if (!l.alive) return;
    fn(g.ctx.currentTime + 0.05);
    l.timers.push(setTimeout(go, rand(min, max) * 1000));
    if (l.timers.length > 50) l.timers.splice(0, 40);
  };
  l.timers.push(setTimeout(go, now ? 0 : rand(min, max) * 1000));
}

function wind(g: Graph, l: Layer, t: number, vol: number, center: number): void {
  const n = g.ctx.createBufferSource();
  n.buffer = g.brown;
  n.loop = true;
  n.start(t, Math.random() * 5);
  const bp = g.ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = center;
  bp.Q.value = 0.7;
  const lfo = osc(g, 'sine', 0.05, t), depth = g.ctx.createGain();
  depth.gain.value = center * 0.55;
  lfo.connect(depth);
  depth.connect(bp.frequency);
  const gain = g.ctx.createGain();
  gain.gain.value = vol;
  const lfo2 = osc(g, 'sine', 0.037, t), d2 = g.ctx.createGain();
  d2.gain.value = vol * 0.45;
  lfo2.connect(d2);
  d2.connect(gain.gain);
  n.connect(bp);
  bp.connect(gain);
  gain.connect(l.gain);
  l.nodes.push(n, lfo, lfo2);
}

export const BEDS = {
  night: (g: Graph) => startLayer(g, (l, t) => {
    wind(g, l, t, 0.5, 380);
    every(g, l, 0.5, 1.4, s => chirp(g, s, rand(4200, 4800), 0.012, l.gain));
    every(g, l, 20, 60, s => owl(g, s, l.gain));
  }, 4),
  day: (g: Graph) => startLayer(g, (l, t) => {
    wind(g, l, t, 0.15, 700);
    every(g, l, 2, 7, s => birds(g, s, l.gain));
  }, 4),
};

/** heartbeat while the wolves choose; starts at 150 Hz with overtones so phone speakers carry it */
export function heartbeat(g: Graph): Layer {
  return startLayer(g, l => every(g, l, 0.95, 0.95, t => { thump(g, t, 0.4, l.gain); thump(g, t + 0.22, 0.26, l.gain); }, true), 1.5);
}

/* ---------- single sounds ---------- */

function chirp(g: Graph, t: number, f: number, vol: number, dest: AudioNode): void {
  const o = osc(g, 'sine', f, t, t + 0.16), n = g.ctx.createGain();
  n.gain.setValueAtTime(0, t);
  for (let k = 0; k < 3; k++) {
    const s = t + k * 0.045;
    n.gain.setValueAtTime(0, s);
    n.gain.linearRampToValueAtTime(vol, s + 0.008);
    n.gain.linearRampToValueAtTime(0, s + 0.03);
  }
  o.connect(n);
  n.connect(dest);
}

function owl(g: Graph, t: number, dest: AudioNode): void {
  for (const [d, len] of [[0, 0.45], [0.8, 0.16], [1.05, 0.7]] as const) {
    const s = t + d, o = osc(g, 'sine', 410, s, s + len + 0.2);
    o.frequency.exponentialRampToValueAtTime(350, s + len);
    const n = env(g, s, 0.06, 0.08, len * 0.3, len * 0.7);
    o.connect(n);
    send(g, n, dest, 0.7);
  }
}

function birds(g: Graph, t: number, dest: AudioNode): void {
  const count = 2 + Math.floor(Math.random() * 4), f = rand(2600, 3600);
  for (let k = 0; k < count; k++) {
    const s = t + k * rand(0.09, 0.16), o = osc(g, 'sine', f, s, s + 0.12);
    o.frequency.exponentialRampToValueAtTime(f * rand(1.2, 1.5), s + 0.07);
    const n = env(g, s, 0.025, 0.01, 0.02, 0.07);
    o.connect(n);
    send(g, n, dest, 0.2);
  }
}

function howl(g: Graph, t: number, k = 1, vol = 0.12): void {
  const dur = 2.8, o = osc(g, 'sawtooth', 330 * k, t, t + dur + 0.2);
  o.frequency.exponentialRampToValueAtTime(560 * k, t + 0.6);
  o.frequency.setValueAtTime(560 * k, t + dur - 1.2);
  o.frequency.exponentialRampToValueAtTime(400 * k, t + dur);
  const vib = osc(g, 'sine', 5.5, t, t + dur + 0.2), vg = g.ctx.createGain();
  vg.gain.value = 7 * k;
  vib.connect(vg);
  vg.connect(o.frequency);
  const lp = g.ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1100;
  lp.Q.value = 3;
  const n = env(g, t, vol, 0.4, dur - 1.4, 1);
  o.connect(lp);
  lp.connect(n);
  send(g, n, g.out, 0.9);
}

function thump(g: Graph, t: number, vol: number, dest: AudioNode): void {
  const o = osc(g, 'triangle', 150, t, t + 0.3);
  o.frequency.exponentialRampToValueAtTime(55, t + 0.15);
  const n = env(g, t, vol, 0.008, 0.02, 0.2);
  o.connect(n);
  n.connect(dest);
}

function bell(g: Graph, t: number, f = 147, vol = 0.1, decay = 2.3): void {
  for (const [r, a] of [[1, 1], [2, 0.5], [2.4, 0.35], [3, 0.25], [4.2, 0.18], [5.4, 0.1]] as const) {
    const o = osc(g, 'sine', f * r, t, t + decay + 0.5), n = env(g, t, vol * a, 0.005, 0, decay / Math.pow(r, 0.3));
    o.connect(n);
    send(g, n, g.out, 0.5);
  }
}

function shimmer(g: Graph, t: number): void {
  [1319, 1568, 1760, 2093, 2637, 3136].forEach((f, k) => {
    const s = t + k * 0.08, o = osc(g, 'sine', f, s, s + 1.2), n = env(g, s, 0.04, 0.005, 0, 1);
    o.connect(n);
    send(g, n, g.out, 0.9);
  });
}

function bubbles(g: Graph, t: number): void {
  for (let k = 0; k < 9; k++) {
    const s = t + k * rand(0.07, 0.16), f = rand(220, 520), o = osc(g, 'sine', f, s, s + 0.14);
    o.frequency.exponentialRampToValueAtTime(f * 2.2, s + 0.08);
    const n = env(g, s, 0.08, 0.005, 0.02, 0.07);
    o.connect(n);
    send(g, n, g.out, 0.4);
  }
}

function harp(g: Graph, t: number): void {
  [523, 659, 784, 1047, 1319, 1568].forEach((f, k) => {
    const s = t + k * 0.09, o = osc(g, 'triangle', f, s, s + 1.4), n = env(g, s, 0.06, 0.004, 0, 1.2);
    o.connect(n);
    send(g, n, g.out, 0.6);
  });
}

function dawnChord(g: Graph, t: number): void {
  for (const f of [262, 330, 392, 523]) {
    const o = osc(g, 'sine', f, t, t + 2.7), n = env(g, t, 0.035, 0.8, 0.4, 1.2);
    o.connect(n);
    send(g, n, g.out, 0.5);
  }
  birds(g, t + 0.6, g.out);
  birds(g, t + 1.4, g.out);
}

function gunshot(g: Graph, t: number): void {
  const n = g.ctx.createBufferSource();
  n.buffer = g.white;
  n.start(t);
  n.stop(t + 0.6);
  const lp = g.ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2200;
  const e = env(g, t, 0.5, 0.002, 0.015, 0.4);
  n.connect(lp);
  lp.connect(e);
  send(g, e, g.out, 1);
  thump(g, t, 0.5, g.out);
}

export function tick(g: Graph, t: number): void {
  const o = osc(g, 'square', 1900, t, t + 0.05), n = env(g, t, 0.03, 0.001, 0, 0.035);
  o.connect(n);
  n.connect(g.out);
}

/** Cues return how long the narrator waits before speaking (ms). The voice may start a little
    before the tail has died away; both run through the same graph, so nothing is cut off. */
export const CUES: Record<CueId, (g: Graph, t: number) => number> = {
  night: (g, t) => { bell(g, t); return 1800; },
  wolf: (g, t) => { howl(g, t); howl(g, t + 0.6, 1.13, 0.07); return 2600; },
  seer: (g, t) => { shimmer(g, t); return 1100; },
  witch: (g, t) => { bubbles(g, t); return 1200; },
  amor: (g, t) => { harp(g, t); return 1200; },
  dawn: (g, t) => { dawnChord(g, t); return 1600; },
  shot: (g, t) => { gunshot(g, t); return 900; },
  gong: (g, t) => { bell(g, t, 98, 0.14); return 1500; },
};
