import type { RoleDef } from '../engine/types';
import { aliveExcept, wakeBlock } from './helpers';

/* Cupid links two players in night 1. The lovers are then woken by their secret codewords, never
   by name. If one lover dies, the other dies of grief; if only the two are left, love wins. */
export const cupid: RoleDef = {
  id: 'cupid',
  name: 'Amor',
  emoji: '💘',
  team: 'village',
  description: 'In der ersten Nacht verliebst du zwei Spieler. Stirbt einer, stirbt der andere vor Kummer.',
  options: {},
  defaults: {},
  nightOrder: 10,
  nights: n => n === 1,
  script: () => [
    ...wakeBlock({
      role: 'cupid', cue: 'amor', wake: 'wake', sleep: 'sleep',
      body: [{ t: 'awake', id: 'cupid.link', kind: 'pick2', actor: { role: 'cupid' } }],
    }),
    { t: 'say', key: 'cupid.lovers', cue: 'amor', words: 'lovers' },
    { t: 'awake', id: 'cupid.look', kind: 'info', actor: { group: 'lovers' }, extraMs: 8000 },
    { t: 'say', key: 'cupid.loversSleep' },
  ],
  act: {
    link: async ({ players, ui }) => {
      const [a, b] = await ui.pick({ prompt: 'Wer soll sich verlieben? Wähle zwei.', candidates: aliveExcept(players), count: 2 });

      return a === undefined || b === undefined ? [] : [{ k: 'link', a, b }];
    },
  },
  onDeath: (death, game) => {
    const link = game.links.find(l => l.includes(death.player));
    const other = link?.find(id => id !== death.player);

    return other !== undefined && game.players[other]!.alive ? [{ k: 'kill', target: other, by: { rule: 'grief' } }] : [];
  },
  win: {
    id: 'love',
    priority: 10,
    check: g => {
      const alive = g.players.filter(p => p.alive);
      const link = g.links[0];

      return alive.length === 2 && !!link && link.every(id => g.players[id]!.alive);
    },
  },
  lines: {
    grusel: {
      wake: ['Amor erwacht. | Wähle zwei Menschen, die sich verlieben sollen.', 'Amor spannt seinen Bogen. | Wen treffen deine beiden Pfeile?'],
      sleep: ['Amor schließt die Augen.', 'Die Pfeile sind verschossen. | Amor schläft ein.'],
      lovers: ['{a} und {b}, | öffnet die Augen. | Ihr seid verliebt. | Schaut euch an – | stirbt einer von euch, stirbt auch der andere.', '{a} und {b}, | öffnet die Augen. | Amors Pfeil hat euch getroffen. | Von nun an seid ihr verbunden – | im Leben und im Tod.'],
      loversSleep: ['Die Verliebten schließen die Augen wieder.'],
    },
    maerchen: {
      wake: ['In dieser ersten Nacht flog Amor über die Dächer. | Wähle zwei, die sich verlieben sollen.'],
      sleep: ['Und Amor flog davon. | Schließ die Augen.'],
      lovers: ['{a} und {b}, | öffnet die Augen. | Ihr habt euch verliebt, | und so soll es bleiben bis ans Ende eurer Tage. | Stirbt einer von euch, stirbt auch der andere.'],
      loversSleep: ['Und die Verliebten schlossen selig die Augen.'],
    },
    kinder: {
      wake: ['Amor wacht auf. | Wer soll sich verlieben? | Such dir zwei aus.'],
      sleep: ['Amor schläft wieder ein.'],
      lovers: ['{a} und {b}, | macht die Augen auf. | Ihr seid ab jetzt verliebt! | Wenn einer von euch rausfliegt, | fliegt der andere auch raus.'],
      loversSleep: ['Die Verliebten machen die Augen wieder zu.'],
    },
  },
};
