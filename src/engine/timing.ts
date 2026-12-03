/* Duration model of awake windows – the timing half of the leak rule.

   For every window the runner draws a target T *before* it knows whether the role is alive.
   A real window lasts max(T, actual), a ghost window max(T, X) with X drawn from what real windows
   of this kind took before. Both therefore end at T unless someone is unusually slow, and slow
   tails are copied into ghosts as well.

   Durations are stored as factors of a base that accounts for the scan: picking among more living
   players takes longer, and the number of living players is public. */
import type { Rng } from './rng';
import type { PublicCtx, WindowKind } from './types';

export interface DurationStore {
  load(kind: WindowKind): number[];
  save(kind: WindowKind, factors: number[]): void;
}

export function memoryStore(): DurationStore {
  const m = new Map<WindowKind, number[]>();

  return { load: k => m.get(k) ?? [], save: (k, f) => void m.set(k, f) };
}

const MIN_SAMPLES = 8;
const MAX_SAMPLES = 60;

export class DurationModel {
  /** samples as of night start: what a real window records must not change later targets of the
      same night, or an alive role would shift the timing of the windows after it */
  private frozen = new Map<WindowKind, number[]>();

  constructor(private readonly store: DurationStore, private readonly scanMs = 2000) {}

  freeze(): void {
    const kinds: WindowKind[] = ['pick1', 'pick2', 'yesNo', 'yesNoPick', 'info'];
    this.frozen = new Map(kinds.map(k => [k, [...this.store.load(k)]]));
  }

  private samples(kind: WindowKind): number[] {
    return this.frozen.get(kind) ?? this.store.load(kind);
  }

  /** Expected effort of a window in ms. */
  base(kind: WindowKind, pub: PublicCtx, extraMs = 0): number {
    const cycle = pub.alive * this.scanMs; // one full pass of the name scan
    const b = { pick1: 4000 + cycle, pick2: 6000 + 2 * cycle, yesNo: 5000, yesNoPick: 6000 + 0.6 * cycle, info: 0 }[kind];

    return b + extraMs;
  }

  /** Target duration T: roughly the 85th percentile of real windows of this kind. */
  target(kind: WindowKind, pub: PublicCtx, extraMs: number, rng: Rng): number {
    const base = this.base(kind, pub, extraMs);
    if (kind === 'info') return base;
    const f = this.samples(kind);
    const factor = f.length >= MIN_SAMPLES ? quantile(f, 0.85) : 1;

    return base * factor * Math.exp(0.08 * rng.normal());
  }

  /** Stand-in for the real duration when the actor is dead. */
  ghost(kind: WindowKind, pub: PublicCtx, extraMs: number, rng: Rng): number {
    if (kind === 'info') return 0;
    const base = this.base(kind, pub, extraMs);
    const f = this.samples(kind);
    const factor = f.length >= MIN_SAMPLES ? rng.pick(f) : Math.exp(Math.log(0.7) + 0.35 * rng.normal());

    return base * factor;
  }

  record(kind: WindowKind, pub: PublicCtx, extraMs: number, actualMs: number): void {
    if (kind === 'info') return;
    const base = this.base(kind, pub, extraMs);
    if (base <= 0) return;
    this.store.save(kind, [...this.store.load(kind), actualMs / base].slice(-MAX_SAMPLES));
  }
}

function quantile(values: readonly number[], q: number): number {
  const s = [...values].sort((a, b) => a - b);

  return s[Math.min(s.length - 1, Math.floor(q * s.length))]!;
}
