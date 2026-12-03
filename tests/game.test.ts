/* Whole games, night and day, with random choices: they always end, and nobody is named at night. */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { nextDayPrompt, runDayPrompt, vote } from '../src/engine/day';
import { Game, validateSetup, type Setup } from '../src/engine/game';
import { rng } from '../src/engine/rng';
import { runNight } from '../src/engine/runner';
import { makeIO, NAMES, randomAnswers } from './harness';

async function playGame(n: number, setup: Setup, seed: number): Promise<{ winner: string; nights: number }> {
  const names = NAMES.slice(0, n);
  const g = new Game(names, setup, 'grusel', seed);
  const r = rng(seed + 1);
  const dayUI = { pick: async ({ candidates }: { candidates: readonly number[] }) => r.pick(candidates) };
  const settleDay = async () => {
    for (let p = nextDayPrompt(g); p; p = nextDayPrompt(g)) await runDayPrompt(g, p, dayUI);
  };
  while (g.night < 30) {
    const { io, run } = makeIO(randomAnswers(seed + g.night));
    await runNight(g, io);
    for (const name of names) expect(run.spoken.join(' ')).not.toContain(name);
    g.resolveNight();
    await settleDay();
    let w = g.winner();
    if (w) return { winner: w, nights: g.night };
    const alive = g.players.filter(p => p.alive).map(p => p.id);
    vote(g, r.next() < 0.15 ? null : r.pick(alive));
    await settleDay();
    w = g.winner();
    if (w) return { winner: w, nights: g.night };
  }
  throw new Error('game did not end');
}

describe('full games', () => {
  it('always end with a winner', async () => {
    await fc.assert(fc.asyncProperty(
      fc.integer({ min: 5, max: 12 }), fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean(), fc.nat(),
      async (n, seer, witch, cupid, hunter, seed) => {
        const roles: Record<string, number> = { wolf: n >= 8 ? 2 : 1 };
        if (seer) roles.seer = 1;
        if (witch) roles.witch = 1;
        if (cupid) roles.cupid = 1;
        if (hunter) roles.hunter = 1;
        const setup = { roles, options: {} };
        fc.pre(validateSetup(NAMES.slice(0, n), setup) === null);
        const { winner } = await playGame(n, setup, seed);
        expect(['village', 'wolf', 'love', 'none']).toContain(winner);
      },
    ), { numRuns: 150 });
  });

  it('rejects unplayable setups with a German message', () => {
    expect(validateSetup(NAMES.slice(0, 4), { roles: { wolf: 1 }, options: {} })).toMatch(/mindestens 5/);
    expect(validateSetup(NAMES.slice(0, 6), { roles: { wolf: 3 }, options: {} })).toMatch(/Zu viele Werwölfe/);
    expect(validateSetup(NAMES.slice(0, 6), { roles: {}, options: {} })).toMatch(/Ohne Werwolf/);
  });
});
