/* New roles plug in without touching the engine: both are defined right here and only registered. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Game } from '../src/engine/game';
import { registerRole, unregisterRole } from '../src/engine/registry';
import { runNight } from '../src/engine/runner';
import type { LineTable, RoleDef } from '../src/engine/types';
import { aliveExcept, wakeBlock } from '../src/roles/helpers';
import { makeIO } from './harness';

const same = (lines: Record<string, string[]>): LineTable => ({ grusel: lines, maerchen: lines, kinder: lines });

const bodyguard: RoleDef = {
  id: 'bodyguard', name: 'Leibwächter', emoji: '🛡️', team: 'village', description: 'Schützt jede Nacht einen Spieler.',
  options: {}, defaults: {}, nightOrder: 15,
  script: () => wakeBlock({
    role: 'bodyguard', cue: 'seer', wake: 'wake', sleep: 'sleep',
    body: [{ t: 'awake', id: 'bodyguard.guard', kind: 'pick1', actor: { role: 'bodyguard' } }],
  }),
  act: {
    guard: async ({ players, self, ui }) =>
      (await ui.pick({ prompt: 'Wen beschützt du?', candidates: aliveExcept(players, self) })).map(target => ({ k: 'protect' as const, target, by: { role: 'bodyguard' } })),
  },
  lines: same({ wake: ['Der Leibwächter erwacht.'], sleep: ['Der Leibwächter schläft ein.'] }),
};

const elder: RoleDef<Record<string, never>, { lives: number }> = {
  id: 'elder', name: 'Dorfältester', emoji: '👴', team: 'village', description: 'Überlebt den ersten Angriff der Werwölfe.',
  options: {}, defaults: {},
  init: () => ({ lives: 2 }),
  resolvers: [{
    phase: 'absorb',
    run: (intents, game, state) => {
      const s = state as { lives: number };

      return intents.filter(i => {
        const onElder = i.k === 'attack' && game.players[i.target]!.role === 'elder';
        if (onElder && s.lives > 1) {
          s.lives--;

          return false;
        }

        return true;
      });
    },
  }],
};

/** one night: the wolves attack the first player with `victimRole`, the bodyguard guards `guardRole` */
async function scenario(victimRole: string, guardRole: string) {
  const g = new Game(['A', 'B', 'C', 'D', 'E', 'F'], { roles: { wolf: 1, bodyguard: 1, elder: 1 }, options: {} }, 'grusel', 5);
  const seat = (role: string) => g.players.find(p => p.role === role)!.id;
  const { io } = makeIO({ ms: 500, yesNo: () => false, pick: w => [seat(w === 'wolf.kill' ? victimRole : guardRole)] });
  await runNight(g, io);

  return { g, deaths: g.resolveNight().map(d => g.players[d.player]!.role) };
}

describe('roles defined outside the engine', () => {
  beforeAll(() => { registerRole(bodyguard); registerRole(elder); });
  afterAll(() => { unregisterRole('bodyguard'); unregisterRole('elder'); });

  it('the elder absorbs the first attack', async () => {
    const { g, deaths } = await scenario('elder', 'villager');
    expect(deaths).toEqual([]);
    expect((g.roleState.elder as { lives: number }).lives).toBe(1);
  });

  it('the bodyguard prevents an attack', async () => {
    expect((await scenario('villager', 'villager')).deaths).toEqual([]);
  });

  it('an unprotected villager dies', async () => {
    expect((await scenario('villager', 'elder')).deaths).toEqual(['villager']);
  });
});
