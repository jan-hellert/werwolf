import type { RoleDef } from '../engine/types';
import { aliveExcept } from './helpers';

/* The hunter has no night. When the hunter dies (night or day), a day prompt lets them shoot. */
export const hunter: RoleDef = {
  id: 'hunter',
  name: 'Jäger',
  emoji: '🏹',
  team: 'village',
  description: 'Wenn du stirbst, nimmst du mit deinem letzten Schuss einen Spieler deiner Wahl mit in den Tod.',
  options: {},
  defaults: {},
  onDeath: (death, game) => (game.players[death.player]!.role === 'hunter'
    ? [{ k: 'dayPrompt', target: death.player, prompt: 'shoot', by: 'hunter' }]
    : []),
  dayCues: { shoot: 'shot' },
  day: {
    shoot: async ({ player, game, ui }) => {
      const target = await ui.pick({ prompt: 'Wen nimmst du mit?', candidates: aliveExcept(game.players, [player]) });

      return [{ k: 'kill', target, by: { role: 'hunter' } }];
    },
  },
  lines: {
    grusel: {
      shoot: ['Du warst der Jäger. | Mit deinem letzten Atemzug legst du an. | Wen nimmst du mit?'],
      shootDone: ['Ein Schuss hallt durchs Dorf.'],
    },
    maerchen: {
      shoot: ['Du warst der Jäger. | Ein letztes Mal hebst du deine Flinte. | Wen nimmst du mit?'],
      shootDone: ['Und ein Schuss hallte durch das Tal.'],
    },
    kinder: {
      shoot: ['Du warst der Jäger. | Bevor du gehst, darfst du noch jemanden mitnehmen. | Wen?'],
      shootDone: ['Peng!'],
    },
  },
};
