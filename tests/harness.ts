/* Test harness: virtual clock, scripted or random silent answers, trace capture. */
import '../src/roles';
import { Game, type Setup } from '../src/engine/game';
import { rng, type Rng } from '../src/engine/rng';
import { runNight, type NightIO } from '../src/engine/runner';
import { DurationModel, memoryStore, type DurationStore } from '../src/engine/timing';
import type { PlayerId, SilentUI, Style, TraceEvent, WindowKind } from '../src/engine/types';

export const NAMES = ['Anna', 'Ben', 'Cleo', 'Dirk', 'Eva', 'Finn', 'Greta', 'Hugo', 'Ida', 'Jan', 'Kim', 'Lars'];

export interface Answers {
  pick(window: string, candidates: readonly PlayerId[], count: number): PlayerId[];
  yesNo(window: string, prompt: string): boolean;
  /** virtual ms each interaction takes */
  ms: number;
}

export function randomAnswers(seed: number, ms = 1500): Answers {
  const r: Rng = rng(seed);

  return {
    ms,
    pick: (_w, c, count) => r.shuffle(c).slice(0, count),
    yesNo: () => r.next() < 0.5,
  };
}

export interface Run {
  trace: TraceEvent[];
  spoken: string[]; // every narrator text, with codewords filled in
  screens: string[]; // every silent screen prompt/card (only for the woken role)
  windows: { id: string; start: number; end: number; real: boolean }[];
  elapsed: number;
}

export function makeIO(answers: Answers): { io: NightIO; run: Run } {
  let t = 0;
  const run: Run = { trace: [], spoken: [], screens: [], windows: [], elapsed: 0 };
  let current: Run['windows'][number] | null = null;
  const ui = (w: { id: string; kind: WindowKind }): SilentUI => {
    current = { id: w.id, start: t, end: t, real: true };
    run.windows.push(current);

    return {
      pick: async ({ prompt, candidates, count = 1 }) => { run.screens.push(prompt); t += answers.ms; return answers.pick(w.id, candidates, count); },
      yesNo: async ({ prompt }) => { run.screens.push(prompt); t += answers.ms; return answers.yesNo(w.id, prompt); },
      show: async (card, ms) => { run.screens.push(JSON.stringify(card)); t += ms; },
      note: text => { run.screens.push(text); },
    };
  };
  // a window ends when the next beat starts
  const close = () => { if (current) { current.end = t; current = null; } };
  const io: NightIO = {
    say: async (line, cue) => { close(); run.spoken.push(line.text); t += (cue ? 2000 : 0) + line.text.length * 60; },
    light: () => close(),
    layer: () => close(),
    ui,
    ghost: w => { current = { id: w.id, start: t, end: t, real: false }; run.windows.push(current); },
    done: () => {},
    sleep: async ms => { t += ms; },
    now: () => t,
  };

  return { io, run };
}

export interface NightCase {
  names?: readonly string[];
  setup: Setup;
  style?: Style;
  seed: number;
  night?: number; // which night to run (earlier nights are skipped, not played)
  dead?: readonly PlayerId[]; // killed before the night (hidden who, public how many)
  prepare?: (g: Game) => void;
  answers: Answers;
  store?: DurationStore;
}

export async function playNight(c: NightCase): Promise<{ game: Game; run: Run }> {
  const game = new Game(c.names ?? NAMES.slice(0, 8), c.setup, c.style ?? 'grusel', c.seed, new DurationModel(c.store ?? memoryStore()));
  game.night = (c.night ?? 1) - 1;
  for (const id of c.dead ?? []) game.players[id]!.alive = false;
  c.prepare?.(game);
  const { io, run } = makeIO(c.answers);
  await runNight(game, io, e => run.trace.push(e));
  run.elapsed = io.now();

  return { game, run };
}

/** a store that already learned durations, so targets and ghosts use recorded samples */
export function trainedStore(seed: number): DurationStore {
  const s = memoryStore(), r = rng(seed);
  for (const k of ['pick1', 'pick2', 'yesNo', 'yesNoPick'] as const) s.save(k, Array.from({ length: 20 }, () => 0.4 + r.next()));

  return s;
}

export function playerWith(game: Game, role: string): PlayerId {
  const p = game.players.find(x => x.role === role);
  if (!p) throw new Error(`no ${role} dealt`);

  return p.id;
}
