/* The "no leak at night" rule as tests: whatever is hidden (who is dead, potions left, what the woken
   players choose), the table must hear, see and time exactly the same night. */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { Game, type Setup } from '../src/engine/game';
import { memoryStore } from '../src/engine/timing';
import { NAMES, playNight, playerWith, randomAnswers, trainedStore, type Answers } from './harness';

const setupArb = fc.record({
  n: fc.integer({ min: 6, max: 12 }),
  wolves: fc.integer({ min: 1, max: 2 }),
  seer: fc.boolean(),
  reveal: fc.constantFrom('role', 'team'),
  witch: fc.boolean(),
  heal: fc.boolean(),
  poison: fc.boolean(),
  cupid: fc.boolean(),
  hunter: fc.boolean(),
}).map(s => {
  const roles: Record<string, number> = { wolf: s.wolves };
  if (s.seer) roles.seer = 1;
  if (s.witch) roles.witch = 1;
  if (s.cupid) roles.cupid = 1;
  if (s.hunter) roles.hunter = 1;
  const setup: Setup = { roles, options: { seer: { reveal: s.reveal }, witch: { heal: s.heal, poison: s.poison } } };

  return { names: NAMES.slice(0, s.n), setup };
});

/** hidden state of one run: which non-wolves are dead (count is public), potions, answers */
const hiddenArb = fc.record({
  pickDead: fc.array(fc.nat(), { maxLength: 12 }),
  heal: fc.boolean(),
  poison: fc.boolean(),
  answers: fc.nat(),
  fast: fc.boolean(),
});

describe('trace invariance', () => {
  it('a night sounds, looks and times the same whatever is hidden', async () => {
    await fc.assert(fc.asyncProperty(
      setupArb, fc.integer({ min: 1, max: 3 }), fc.integer({ min: 0, max: 2 }), fc.nat(), fc.boolean(), hiddenArb, hiddenArb,
      async ({ names, setup }, night, deadCount, seed, trained, hA, hB) => {
        // the deal depends only on the seed; look at it to choose dead players among non-wolves
        const probe = new Game(names, setup, 'grusel', seed);
        const nonWolves = probe.players.filter(p => probe.teamOf(p.id) !== 'wolf').map(p => p.id);
        const pickDead = (h: typeof hA) => {
          const pool = [...nonWolves], out: number[] = [];
          for (let i = 0; i < deadCount && pool.length > 1; i++) out.push(pool.splice((h.pickDead[i] ?? 0) % pool.length, 1)[0]!);

          return out;
        };
        const run = (h: typeof hA) => playNight({
          names, setup, seed, night,
          dead: pickDead(h),
          store: trained ? trainedStore(seed) : memoryStore(),
          answers: randomAnswers(h.answers, h.fast ? 300 : 4000),
          prepare: g => { if (g.roleState.witch) g.roleState.witch = { heal: h.heal, poison: h.poison }; },
        });
        const [a, b] = [await run(hA), await run(hB)];
        expect(b.run.trace).toEqual(a.run.trace);
      },
    ), { numRuns: 300 });
  });
});

describe('witch regression', () => {
  const setup: Setup = { roles: { wolf: 1, witch: 1 }, options: {} };
  const answers = (yes: boolean): Answers => ({ ms: 800, pick: (_w, c) => [c[0]!], yesNo: () => yes });
  const cases = {
    'alive, both potions, yes': { potions: { heal: true, poison: true }, yes: true, dead: false },
    'alive, both potions, no': { potions: { heal: true, poison: true }, yes: false, dead: false },
    'alive, no potions left': { potions: { heal: false, poison: false }, yes: true, dead: false },
    'dead': { potions: { heal: true, poison: true }, yes: true, dead: true },
  };

  it('all paths produce the identical trace and never speak a target question', async () => {
    const traces = [];
    for (const [, c] of Object.entries(cases)) {
      const { run } = await playNight({
        setup, seed: 7, answers: answers(c.yes),
        prepare: g => {
          g.roleState.witch = { ...c.potions };
          if (c.dead) {
            // kill the witch and one other non-wolf in the alive case below to keep the count equal
            g.players[playerWith(g, 'witch')]!.alive = false;
          } else {
            g.players[g.players.find(p => p.role === 'villager')!.id]!.alive = false;
          }
        },
      });
      expect(run.spoken.join(' ')).not.toMatch(/Wen vergiftest|Wen willst du vergiften/);
      expect(run.trace.filter(e => e.t === 'say' && e.key === 'witch.poisonQ')).toHaveLength(1);
      traces.push(run.trace);
    }
    for (const t of traces.slice(1)) expect(t).toEqual(traces[0]);
  });

  it('options shape the script publicly: heal-only and poison-only witches', async () => {
    const keys = async (heal: boolean, poison: boolean) => (await playNight({
      setup: { roles: { wolf: 1, witch: 1 }, options: { witch: { heal, poison } } }, seed: 3, answers: randomAnswers(1),
    })).run.trace.flatMap(e => (e.t === 'say' || e.t === 'awake') ? [e.t === 'say' ? e.key : e.id] : []).filter(k => k.startsWith('witch'));
    expect(await keys(true, false)).toEqual(['witch.wake', 'witch.heal', 'witch.sleep']);
    expect(await keys(false, true)).toEqual(['witch.wakePlain', 'witch.poisonQ', 'witch.poison', 'witch.sleep']);
    expect(await keys(false, false)).toEqual([]);
  });
});

describe('night speech', () => {
  it('never contains a player name, only codewords', async () => {
    await fc.assert(fc.asyncProperty(setupArb, fc.nat(), fc.nat(), async ({ names, setup }, seed, a) => {
      const { run } = await playNight({ names, setup, seed, answers: randomAnswers(a) });
      const spoken = run.spoken.join(' ');
      for (const n of names) expect(spoken).not.toContain(n);
    }), { numRuns: 100 });
  });
});
