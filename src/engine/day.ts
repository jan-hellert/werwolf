/* Day phase: everyone's eyes are open, so choices are made by touch and may be shown openly. */
import type { Game } from './game';
import { getRole } from './registry';
import type { DayUI, Death, Intent, PlayerId } from './types';

export type DayPrompt = Extract<Intent, { k: 'dayPrompt' }>;

/** Takes the next pending day prompt (e.g. a dead hunter's shot), if any. */
export function nextDayPrompt(game: Game): DayPrompt | undefined {
  return game.dayPrompts.shift();
}

export async function runDayPrompt(game: Game, prompt: DayPrompt, ui: DayUI): Promise<Death[]> {
  const action = getRole(prompt.by).day?.[prompt.prompt];
  if (!action) return [];

  return game.resolveDay(await action({ player: prompt.target, game: game.view(), ui }));
}

/** The village's verdict; null = no majority, nobody dies. */
export function vote(game: Game, target: PlayerId | null): Death[] {
  return target === null ? [] : game.resolveDay([{ k: 'kill', target, by: { rule: 'vote' } }]);
}
