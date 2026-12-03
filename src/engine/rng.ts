/* Seedable RNG (mulberry32). The engine keeps separate streams so that draws in one place
   (e.g. a ghost wait) can never shift the draws in another (line variants, window targets). */

export interface Rng {
  next(): number; // [0, 1)
  int(n: number): number; // 0 … n-1
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: readonly T[]): T[];
  normal(): number; // standard normal
}

export function rng(seed: number): Rng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n: number) => Math.floor(next() * n);

  return {
    next,
    int,
    pick: items => {
      if (!items.length) throw new Error('pick from empty list');

      return items[int(items.length)]!;
    },
    shuffle: items => {
      const out = [...items];
      for (let i = out.length - 1; i > 0; i--) {
        const j = int(i + 1);
        [out[i], out[j]] = [out[j]!, out[i]!];
      }

      return out;
    },
    normal: () => {
      const u = Math.max(next(), 1e-12);

      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next());
    },
  };
}

/** Derive an independent stream from a seed and a name. */
export function stream(seed: number, name: string): Rng {
  let h = seed ^ 0x9e3779b9;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x85ebca6b);

  return rng(h);
}
