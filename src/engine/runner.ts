/* Executes a night's public script against an IO port.

   For an awake window the runner draws the target time T first, then runs the role's silent action
   if the actor is alive, otherwise waits like a ghost. Either way the window ends at max(T, …).
   Ghost steps therefore need no code in the roles. */
import type { Game, Line } from './game';
import { getRole } from './registry';
import type { Beat, CueId, LayerId, SilentUI, TraceEvent, WindowKind } from './types';

export interface NightIO {
  /** plays the cue (if any), waits for it, then speaks the line; resolves when done */
  say(line: Line, cue?: CueId): Promise<void>;
  light(on: boolean): void;
  layer(id: LayerId, on: boolean): void;
  /** screen-only UI for a real window */
  ui(window: { id: string; kind: WindowKind }): SilentUI;
  /** a ghost window started: show the same neutral night screen as a real one would */
  ghost(window: { id: string; kind: WindowKind }): void;
  /** the action is done before T: show "Fertig – Augen zu" until the window ends */
  done(remainingMs: number): void;
  sleep(ms: number): Promise<void>;
  now(): number;
}

export async function runNight(game: Game, io: NightIO, trace?: (e: TraceEvent) => void): Promise<void> {
  for (const beat of game.startNight()) await runBeat(game, io, beat, trace);
}

async function runBeat(game: Game, io: NightIO, b: Beat, trace?: (e: TraceEvent) => void): Promise<void> {
  switch (b.t) {
    case 'say': {
      const words = b.words === 'lovers' ? game.loverWords() : [];
      const line = game.line(b.key, words);
      if (b.cue) trace?.({ t: 'cue', id: b.cue });
      trace?.({ t: 'say', key: line.key, variant: line.variant, words: words.length });
      await io.say(line, b.cue);

      return;
    }
    case 'light':
      trace?.(b);
      io.light(b.on);

      return;
    case 'layer':
      trace?.(b);
      io.layer(b.id, b.on);

      return;
    case 'pause':
      trace?.(b);
      await io.sleep(b.ms);

      return;
    case 'awake':
      await runWindow(game, io, b, trace);
  }
}

async function runWindow(game: Game, io: NightIO, b: Extract<Beat, { t: 'awake' }>, trace?: (e: TraceEvent) => void): Promise<void> {
  const pub = game.publicCtx();
  // drawn before anything hidden is looked at, so T is the same on every path
  const target = game.timing.target(b.kind, pub, b.extraMs ?? 0, game.rngTiming);
  trace?.({ t: 'awake', id: b.id, targetMs: Math.round(target) });
  const start = io.now();
  const [roleId, name] = splitId(b.id);
  const action = getRole(roleId).act?.[name];
  const actors = game.actorPlayers(b.actor);
  const window = { id: b.id, kind: b.kind };

  if (action && actors.length) {
    const intents = await action({
      options: game.options(roleId),
      state: game.roleState[roleId],
      players: game.players,
      self: actors,
      pending: game.pending,
      links: game.links,
      ui: io.ui(window),
      teamOf: id => game.teamOf(id),
    });
    game.addIntents(intents);
    game.timing.record(b.kind, pub, b.extraMs ?? 0, io.now() - start);
  } else {
    io.ghost(window);
    await io.sleep(game.timing.ghost(b.kind, pub, b.extraMs ?? 0, game.rngGhost));
  }

  const rest = target - (io.now() - start);
  if (rest > 0) {
    io.done(rest);
    await io.sleep(rest);
  }
}

function splitId(id: string): [string, string] {
  const dot = id.indexOf('.');
  if (dot < 0) throw new Error(`window id "${id}" must be "<role>.<name>"`);

  return [id.slice(0, dot), id.slice(dot + 1)];
}
