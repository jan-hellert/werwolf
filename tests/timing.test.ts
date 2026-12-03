/* Window timing: a window ends at max(T, actual) when real, max(T, X) when a ghost. */
import { describe, expect, it } from 'vitest';
import { rng } from '../src/engine/rng';
import { DurationModel } from '../src/engine/timing';
import type { TraceEvent } from '../src/engine/types';
import { playNight, playerWith, trainedStore, type Answers } from './harness';

const setup = { roles: { wolf: 1, seer: 1 }, options: {} };
const answers = (ms: number): Answers => ({ ms, pick: (_w, c) => [c[0]!], yesNo: () => true });

async function seerWindow(ms: number, dead: boolean) {
  const { run } = await playNight({
    setup, seed: 21, answers: answers(ms),
    prepare: g => {
      const seer = playerWith(g, 'seer');
      // same public alive count in both cases: kill the seer or a villager
      g.players[dead ? seer : g.players.find(p => p.role === 'villager')!.id]!.alive = false;
    },
  });
  const target = (run.trace.find(e => e.t === 'awake' && e.id === 'seer.look') as Extract<TraceEvent, { t: 'awake' }>).targetMs;
  const w = run.windows.find(x => x.id === 'seer.look')!;

  return { target, duration: w.end - w.start, real: w.real };
}

describe('window timing', () => {
  it('a quick real window lasts exactly T', async () => {
    const w = await seerWindow(500, false);
    expect(w.real).toBe(true);
    expect(Math.abs(w.duration - w.target)).toBeLessThanOrEqual(1);
  });

  it('a slow real window lasts as long as the player needs', async () => {
    const w = await seerWindow(120_000, false);
    // pick (120 s) + the 3 s result card
    expect(w.duration).toBe(123_000);
    expect(w.duration).toBeGreaterThan(w.target);
  });

  it('a ghost window lasts at least T, with the same T as the real one', async () => {
    const real = await seerWindow(500, false), ghost = await seerWindow(500, true);
    expect(ghost.real).toBe(false);
    expect(ghost.target).toBe(real.target);
    expect(ghost.duration).toBeGreaterThanOrEqual(ghost.target - 1);
  });
});

describe('duration model', () => {
  it('what a real window records during a night does not change later targets of that night', () => {
    // otherwise a living role would shift the timing of the same-kind windows after it
    const m = new DurationModel(trainedStore(1));
    const pub = { night: 1, setup: {}, alive: 8 };
    m.freeze();
    const before = m.target('pick1', pub, 0, rng(5));
    for (let i = 0; i < 30; i++) m.record('pick1', pub, 0, 999_999);
    expect(m.target('pick1', pub, 0, rng(5))).toBe(before);
    m.freeze(); // next night: the new samples count
    expect(m.target('pick1', pub, 0, rng(5))).toBeGreaterThan(before);
  });
});
