import type { RoleDef } from '../engine/types';
import { aliveExcept, wakeBlock } from './helpers';

export const wolf: RoleDef = {
  id: 'wolf',
  name: 'Werwolf',
  emoji: '🐺',
  team: 'wolf',
  description: 'Jede Nacht wählt ihr Werwölfe gemeinsam ein Opfer. Ihr gewinnt, wenn ihr so viele seid wie die übrigen Dorfbewohner.',
  max: 6,
  options: {},
  defaults: {},
  nightOrder: 20,
  script: (_o, pub) => wakeBlock({
    role: 'wolf', cue: 'wolf', layer: 'heart', wake: pub.night === 1 ? 'wake1' : 'wake', sleep: 'sleep',
    body: [{ t: 'awake', id: 'wolf.kill', kind: 'pick1', actor: { team: 'wolf' } }],
  }),
  act: {
    kill: async ({ players, ui, teamOf }) => {
      const victims = players.filter(p => p.alive && teamOf(p.id) !== 'wolf').map(p => p.id);
      const [target] = await ui.pick({ prompt: 'Wen wählt ihr?', candidates: victims.length ? victims : aliveExcept(players) });

      return target === undefined ? [] : [{ k: 'attack', target, by: { team: 'wolf' } }];
    },
  },
  lines: {
    grusel: {
      wake1: ['Die Werwölfe erwachen | und erkennen einander. | Einigt euch lautlos auf ein Opfer.', 'Gelbe Augen öffnen sich in der Dunkelheit. | Werwölfe, erwacht und erkennt einander. | Wählt lautlos euer Opfer.'],
      wake: ['Die Werwölfe erwachen. | Sie sind hungrig. | Einigt euch lautlos auf ein Opfer.', 'Der Mond steht hoch. | Werwölfe, öffnet die Augen. | Wer soll heute Nacht nicht mehr aufwachen?', 'Die Werwölfe schleichen durch die Gassen. | Wählt lautlos euer Opfer.'],
      sleep: ['Die Werwölfe sind satt | und schließen die Augen.', 'Die Werwölfe ziehen sich in den Wald zurück. | Schließt die Augen.'],
    },
    maerchen: {
      wake1: ['Doch in jenem Dorf lebten nicht nur Menschen. | Werwölfe, öffnet die Augen | und erkennt einander. | Wählt lautlos euer Opfer.'],
      wake: ['Und wieder erwachten die Werwölfe, | hungriger als zuvor. | Wählt lautlos euer Opfer.', 'Als der Mond am höchsten stand, | öffneten die Werwölfe ihre Augen. | Wählt lautlos euer Opfer.'],
      sleep: ['Und die Werwölfe schlichen zurück in ihre Betten. | Schließt die Augen.', 'Die Werwölfe sind satt | und schließen die Augen.'],
    },
    kinder: {
      wake1: ['Die Wölfe wachen auf! | Schaut, wer noch ein Wolf ist. | Sucht euch leise jemanden aus.'],
      wake: ['Die Wölfe wachen auf. | Ihr Magen knurrt! | Sucht euch leise jemanden aus.'],
      sleep: ['Die Wölfe gähnen | und schlafen wieder ein.'],
    },
  },
};
