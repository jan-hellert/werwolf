import { describe, expect, it } from 'vitest';
import { Game } from '../src/engine/game';
import { nextDayPrompt } from '../src/engine/day';
import { NAMES } from './harness';

/** a game with fixed seats: 0 wolf, 1 witch, 2 cupid, 3 hunter, 4–7 villagers */
function fixedGame(): Game {
  const g = new Game(NAMES.slice(0, 8), { roles: { wolf: 1, witch: 1, cupid: 1, hunter: 1 }, options: {} }, 'grusel', 1);
  ['wolf', 'witch', 'cupid', 'hunter', 'villager', 'villager', 'villager', 'villager'].forEach((r, i) => { g.players[i]!.role = r; });

  return g;
}

describe('night resolution', () => {
  it('heal beats attack, poison kills, grief follows, hunter gets a day prompt, list sorted by seat', () => {
    const g = fixedGame();
    const A = 5, B = 4, C = 3; // A attacked and healed, B poisoned, C (hunter) loves B
    g.addIntents([{ k: 'link', a: B, b: C }]);
    g.addIntents([
      { k: 'attack', target: A, by: { team: 'wolf' } },
      { k: 'protect', target: A, by: { role: 'witch' } },
      { k: 'kill', target: B, by: { role: 'witch' } },
    ]);
    const deaths = g.resolveNight();
    // cause order would be B (poison) then C (grief); the list must be by seat instead
    expect(deaths.map(d => d.player)).toEqual([C, B]);
    expect(g.players[A]!.alive).toBe(true);
    expect(nextDayPrompt(g)).toMatchObject({ target: C, prompt: 'shoot', by: 'hunter' });
  });

  it('lovers win when only they are left', () => {
    const g = fixedGame();
    g.addIntents([{ k: 'link', a: 0, b: 6 }]);
    g.players.forEach(p => { if (p.id !== 0 && p.id !== 6) p.alive = false; });
    expect(g.winner()).toBe('love');
  });

  it('village wins without wolves, wolves win at parity, nobody left is a draw', () => {
    const g = fixedGame();
    g.players[0]!.alive = false;
    expect(g.winner()).toBe('village');
    const h = fixedGame();
    h.players.forEach(p => { p.alive = p.id === 0 || p.id === 7; });
    expect(h.winner()).toBe('wolf');
    const i = fixedGame();
    i.players.forEach(p => { p.alive = false; });
    expect(i.winner()).toBe('none');
  });
});
