/* What the app shows right now. The game flow sets a screen and awaits the user's answer;
   screens resolve it. One screen at a time keeps the flow a plain async function. */
import type { Card, PlayerId, Team } from '../engine/types';

export interface Candidate {
  id: PlayerId;
  label: string;
}

export interface DeathRow {
  name: string;
  emoji: string;
  role: string;
  lover: boolean;
}

export type Screen =
  | { kind: 'setup' }
  | { kind: 'gestureTest' }
  | { kind: 'pass'; name: string; index: number; total: number; done: () => void }
  | { kind: 'reveal'; emoji: string; role: string; team: Team; description: string; options: string | null; word: string; done: () => void }
  | { kind: 'aim'; done: () => void }
  // night: the narration line is shown at the top of every night screen
  | { kind: 'narr' }
  | { kind: 'pick'; prompt: string; candidates: Candidate[]; count: 1 | 2; done: (ids: PlayerId[]) => void }
  | { kind: 'yesNo'; prompt: string; card?: Card; done: (yes: boolean) => void }
  | { kind: 'card'; card: Card }
  | { kind: 'eyesClosed' }
  | { kind: 'ghost'; candidates: Candidate[] }
  // day
  | { kind: 'deaths'; title: string; deaths: DeathRow[]; button: string; done: () => void }
  | { kind: 'dayPick'; title: string; prompt: string; candidates: Candidate[]; button: string; allowNone?: string; done: (id: PlayerId | null) => void }
  | { kind: 'day'; minutes: number; alive: Candidate[]; dead: Candidate[]; onThirty: () => void; onTick: () => void; onTimeUp: () => void; done: () => void }
  | { kind: 'message'; title: string; button: string; done: () => void }
  | { kind: 'end'; title: string; winner: string; rows: (DeathRow & { alive: boolean; word: string })[]; done: () => void };

export const ui = $state({
  screen: { kind: 'setup' } as Screen,
  narration: '', // last narrator line (night and day)
  night: 0,
  light: false, // "moonlight": bright screen that lights the hands for the camera
  sun: false,
});

/** Show a screen that ends with a user action; resolves with its result. */
export function ask<T>(make: (done: (v: T) => void) => Screen): Promise<T> {
  return new Promise<T>(resolve => {
    ui.screen = make(resolve);
  });
}
