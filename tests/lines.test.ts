/* Line hygiene: every line the scripts can ask for exists in every style; placeholders are only the
   codeword slots {a}/{b}; the whole set can therefore be pre-rendered as audio. */
import { describe, expect, it } from 'vitest';
import '../src/roles';
import { Game } from '../src/engine/game';
import { lineIndex } from '../src/engine/lines';
import { allRoles } from '../src/engine/registry';
import { STYLES } from '../src/engine/types';
import { NAMES } from './harness';

describe('lines', () => {
  const index = lineIndex();

  it('every style has the same keys', () => {
    const keys = (s: (typeof STYLES)[number]) => Object.keys(index[s]).sort();
    for (const s of STYLES) expect(keys(s), s).toEqual(keys('grusel'));
  });

  it('every variant is non-empty and uses no placeholder but {a} and {b}', () => {
    for (const s of STYLES) {
      for (const [key, variants] of Object.entries(index[s])) {
        expect(variants.length, key).toBeGreaterThan(0);
        for (const v of variants) {
          expect(v.trim(), key).not.toBe('');
          for (const m of v.matchAll(/\{(\w+)\}/g)) expect(['a', 'b'], `${s} ${key}: ${v}`).toContain(m[1]);
        }
      }
    }
  });

  it('every key a script can ask for exists, for all option combinations and nights', () => {
    for (const heal of [true, false]) for (const poison of [true, false]) for (const reveal of ['role', 'team']) {
      const roles = Object.fromEntries(allRoles().filter(r => r.id !== 'villager').map(r => [r.id, 1]));
      const g = new Game(NAMES.slice(0, 10), { roles, options: { witch: { heal, poison }, seer: { reveal } } }, 'grusel', 1);
      for (let n = 1; n <= 2; n++) {
        for (const b of g.startNight()) if (b.t === 'say') for (const s of STYLES) expect(index[s][b.key], `${s} ${b.key}`).toBeDefined();
      }
    }
  });

  it('codeword slots appear only in lines spoken with words', () => {
    for (const [key, variants] of Object.entries(index.grusel)) {
      if (key === 'cupid.lovers') continue;
      for (const v of variants) expect(v, key).not.toMatch(/\{[ab]\}/);
    }
  });
});
