/* Bridges the engine's NightIO port to the screens, the audio and the clock. */
import type { AudioOut } from '../audio/audio';
import type { Game } from '../engine/game';
import { shownText } from '../engine/lines';
import type { NightIO } from '../engine/runner';
import type { PlayerId, SilentUI } from '../engine/types';
import { ask, ui, type Candidate } from './screen.svelte';
import { settings } from './settings.svelte';

export const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

export function candidates(game: Game, ids: readonly PlayerId[]): Candidate[] {
  return ids.map(id => ({ id, label: game.players[id]!.name }));
}

export function nightIO(game: Game, audio: AudioOut): NightIO {
  const silent = (): SilentUI => ({
    pick: ({ prompt, candidates: ids, count = 1 }) =>
      ask<PlayerId[]>(done => ({ kind: 'pick', prompt, candidates: candidates(game, ids), count, done })),
    yesNo: ({ prompt, card }) => ask<boolean>(done => ({ kind: 'yesNo', prompt, card, done })),
    show: async (card, ms) => {
      ui.screen = { kind: 'card', card };
      await sleep(ms);
    },
    note: text => {
      ui.screen = { kind: 'card', card: { kind: 'text', text } };
    },
  });

  return {
    say: async (line, cue) => {
      ui.narration = shownText(line.text);
      ui.screen = { kind: 'narr' };
      await audio.say(line, cue);
    },
    light: on => {
      ui.light = on && settings.moonlight;
    },
    layer: (id, on) => audio.layer(id, on),
    ui: () => silent(),
    // nobody has their eyes open, but the screen should look like a real choice (brightness)
    ghost: () => {
      ui.screen = { kind: 'ghost', candidates: candidates(game, game.players.filter(p => p.alive).map(p => p.id)) };
    },
    done: () => {
      ui.screen = { kind: 'eyesClosed' };
    },
    sleep,
    now: () => performance.now(),
  };
}
