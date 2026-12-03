/* The whole game as one async function: reveal, aim, then nights and days until someone wins.
   Screens are awaited (ask), the narrator speaks in parallel with what is shown. */
import type { AudioOut } from '../audio/audio';
import { nextDayPrompt, runDayPrompt, vote } from '../engine/day';
import { Game, type Line } from '../engine/game';
import { shownText } from '../engine/lines';
import { getRole } from '../engine/registry';
import { runNight } from '../engine/runner';
import { DurationModel, type DurationStore } from '../engine/timing';
import type { CueId, Death, PlayerId, WindowKind } from '../engine/types';
import { candidates, nightIO, sleep } from './nightIO';
import { ask, ui, type DeathRow } from './screen.svelte';
import { settings } from './settings.svelte';

const END_LINES: Record<string, string> = { village: 'common.endVillage', wolf: 'common.endWolf', love: 'common.endLove', none: 'common.endNone' };
const END_TITLES: Record<string, string> = { village: 'Das Dorf gewinnt', wolf: 'Die Werwölfe gewinnen', love: 'Die Liebe gewinnt', none: 'Niemand gewinnt' };

function durationStore(): DurationStore {
  const key = (k: WindowKind) => `ww2-dur-${k}`;

  return {
    load: k => { try { return JSON.parse(localStorage.getItem(key(k)) ?? '[]'); } catch { return []; } },
    save: (k, f) => { try { localStorage.setItem(key(k), JSON.stringify(f)); } catch { /* not remembered */ } },
  };
}

export function newGame(): Game {
  const roles = Object.fromEntries(Object.entries(settings.roles).filter(([, c]) => c > 0));
  const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;

  return new Game(settings.names, { roles, options: settings.options }, settings.style, seed, new DurationModel(durationStore(), settings.scanMs));
}

export async function playGame(game: Game, audio: AudioOut): Promise<void> {
  // speaking by day runs alongside the screen; lines queue up so they never overlap
  let voice = Promise.resolve();
  const narrate = (key: string, cue?: CueId): Line => {
    const line = game.line(key);
    voice = voice.then(() => {
      ui.narration = shownText(line.text);

      return audio.say(line, cue);
    });

    return line;
  };
  const deathRows = (deaths: readonly Death[]): DeathRow[] => deaths.map(d => {
    const p = game.players[d.player]!, r = getRole(p.role);

    return { name: p.name, emoji: r.emoji, role: r.name, lover: game.links.some(l => l.includes(p.id)) };
  });
  const aliveIds = () => game.players.filter(p => p.alive).map(p => p.id);

  /** day prompts (hunter …) and the win check; returns true when the game is over */
  const settle = async (): Promise<boolean> => {
    for (let prompt = nextDayPrompt(game); prompt; prompt = nextDayPrompt(game)) {
      const who = game.players[prompt.target]!;
      narrate(`${prompt.by}.${prompt.prompt}`);
      const deaths = await runDayPrompt(game, prompt, {
        pick: ({ prompt: question, candidates: ids }) => ask<PlayerId | null>(done => ({
          kind: 'dayPick', title: who.name, prompt: question, candidates: candidates(game, ids), button: 'Bestätigen', done,
        })).then(id => id ?? ids[0]!),
      });
      if (deaths.length) {
        narrate(`${prompt.by}.${prompt.prompt}Done`, getRole(prompt.by).dayCues?.[prompt.prompt]);
        await ask<void>(done => ({ kind: 'deaths', title: 'Getroffen', deaths: deathRows(deaths), button: 'Weiter', done }));
      }
    }
    const w = game.winner();
    if (!w) return false;
    audio.bed(null);
    narrate(END_LINES[w]!, w === 'wolf' ? 'wolf' : w === 'love' ? 'amor' : w === 'none' ? 'gong' : 'dawn');
    await ask<void>(done => ({
      kind: 'end', title: END_TITLES[w]!, winner: w, done,
      rows: game.players.map(p => ({ ...deathRows([{ player: p.id, cause: { rule: 'end' } }])[0]!, alive: p.alive, word: p.word })),
    }));

    return true;
  };

  // role reveal: pass the phone around
  for (const p of game.players) {
    await ask<void>(done => ({ kind: 'pass', name: p.name, index: p.id, total: game.players.length, done }));
    const r = getRole(p.role);
    await ask<void>(done => ({
      kind: 'reveal', emoji: r.emoji, role: r.name, team: r.team, description: r.description,
      options: r.describeOptions?.(game.options(p.role)) ?? null, word: p.word, done,
    }));
  }
  await ask<void>(done => ({ kind: 'aim', done }));

  for (;;) {
    // night
    ui.sun = false;
    ui.night = game.night + 1;
    audio.bed('night');
    await runNight(game, nightIO(game, audio));
    ui.light = false;

    // dawn
    const deaths = game.resolveNight();
    ui.sun = true;
    audio.bed('day');
    narrate(deaths.length ? 'common.dawnDead' : 'common.dawnNone', 'dawn');
    if (deaths.length) narrate('common.deaths');
    await ask<void>(done => ({
      kind: 'deaths', title: deaths.length ? 'Der Morgen graut' : 'Niemand ist gestorben', deaths: deathRows(deaths), button: 'Weiter', done,
    }));
    if (await settle()) return;

    // day: discussion and vote
    narrate('common.dayStart');
    await ask<void>(done => ({
      kind: 'day', minutes: settings.discussionMin, done,
      onThirty: () => narrate('common.thirty'),
      onTick: () => audio.tick(),
      onTimeUp: () => narrate('common.timeUp', 'gong'),
      alive: candidates(game, aliveIds()),
      dead: candidates(game, game.players.filter(p => !p.alive).map(p => p.id)),
    }));
    narrate('common.vote');
    const target = await ask<PlayerId | null>(done => ({
      kind: 'dayPick', title: 'Abstimmung', prompt: 'Tippt an, wen die Mehrheit gewählt hat.', candidates: candidates(game, aliveIds()),
      button: 'Ans Dorf ausliefern', allowNone: 'Unentschieden – heute stirbt niemand', done,
    }));
    const verdict = vote(game, target);
    if (verdict.length) {
      narrate('common.verdict', 'gong');
      await ask<void>(done => ({ kind: 'deaths', title: 'Das Urteil', deaths: deathRows(verdict), button: 'Weiter', done }));
    } else {
      narrate('common.undecided');
      await ask<void>(done => ({ kind: 'message', title: 'Heute stirbt niemand', button: 'Weiter', done }));
    }
    if (await settle()) return;

    narrate('common.sunset');
    await ask<void>(done => ({ kind: 'message', title: 'Die Sonne geht unter', button: 'Die Nacht beginnt', done }));
    await voice;
    await sleep(300);
  }
}
