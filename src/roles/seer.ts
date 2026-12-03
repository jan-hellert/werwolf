import type { RoleDef } from '../engine/types';
import { aliveExcept, wakeBlock } from './helpers';

export interface SeerOptions {
  reveal: 'role' | 'team';
}

export const seer: RoleDef<SeerOptions> = {
  id: 'seer',
  name: 'Seherin',
  emoji: '🔮',
  team: 'village',
  description: 'Jede Nacht darfst du einem Mitspieler ins Herz blicken.',
  options: {
    reveal: {
      kind: 'choice', label: 'Was sieht die Seherin?', default: 'role',
      choices: [{ value: 'role', label: 'Die genaue Rolle' }, { value: 'team', label: 'Nur gut oder böse' }],
    },
  },
  defaults: { reveal: 'role' },
  describeOptions: o => (o.reveal === 'team' ? 'Du siehst nur, ob jemand gut oder böse ist.' : 'Du siehst die genaue Rolle.'),
  nightOrder: 30,
  script: () => wakeBlock({
    role: 'seer', cue: 'seer', wake: 'wake', sleep: 'sleep',
    body: [{ t: 'awake', id: 'seer.look', kind: 'pick1', actor: { role: 'seer' }, extraMs: 3500 }],
  }),
  act: {
    look: async ({ options, players, self, ui, teamOf }) => {
      const [target] = await ui.pick({ prompt: 'Wen willst du durchschauen?', candidates: aliveExcept(players, self) });
      if (target === undefined) return [];
      await ui.show(options.reveal === 'team'
        ? { kind: 'team', player: target, team: teamOf(target) }
        : { kind: 'role', player: target, role: players[target]!.role }, 3000);

      return [];
    },
  },
  lines: {
    grusel: {
      wake: ['Die Seherin erwacht. | Wessen Geheimnis willst du heute Nacht ergründen?', 'Die Seherin blickt in ihre Kristallkugel. | Wen willst du durchschauen?'],
      sleep: ['Die Seherin schläft wieder ein.', 'Die Kugel wird dunkel. | Die Seherin schließt die Augen.'],
    },
    maerchen: {
      wake: ['Nun erwachte die weise Seherin. | Wessen Geheimnis willst du ergründen?', 'Die Seherin entzündete eine Kerze | und blickte in ihre Kugel. | Wen willst du durchschauen?'],
      sleep: ['Und die Seherin blies die Kerze aus. | Schließ die Augen.', 'Die Seherin schläft wieder ein.'],
    },
    kinder: {
      wake: ['Die Seherin wacht auf. | Über wen möchtest du ein Geheimnis erfahren?'],
      sleep: ['Die Seherin schläft wieder ein.'],
    },
  },
};
