import type { Beat, CueId, LayerId } from '../engine/types';

/** The usual shape of a role's night: light on, wake line (with cue), windows, light off, sleep line.
    The light is on for the whole block – real or ghost – because brightness shows through eyelids. */
export function wakeBlock(o: { role: string; cue: CueId; wake: string; body: Beat[]; sleep: string; layer?: LayerId }): Beat[] {
  return [
    { t: 'light', on: true },
    ...(o.layer ? [{ t: 'layer', id: o.layer, on: true } as Beat] : []),
    { t: 'say', key: `${o.role}.${o.wake}`, cue: o.cue },
    ...o.body,
    ...(o.layer ? [{ t: 'layer', id: o.layer, on: false } as Beat] : []),
    { t: 'light', on: false },
    { t: 'say', key: `${o.role}.${o.sleep}` },
  ];
}

/** candidates: living players except the given ones */
export const aliveExcept = (players: readonly { id: number; alive: boolean }[], except: readonly number[] = []) =>
  players.filter(p => p.alive && !except.includes(p.id)).map(p => p.id);
