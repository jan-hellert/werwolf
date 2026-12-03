import type { Beat, Card, RoleDef } from '../engine/types';
import { aliveExcept, wakeBlock } from './helpers';

export interface WitchOptions {
  heal: boolean;
  poison: boolean;
}

interface WitchState {
  heal: boolean; // potion still there
  poison: boolean;
}

/* Leak rule: both windows always run when the option is on – potion left or not, witch alive or
   dead – and the poison question is one fixed line that already includes the target choice. */
export const witch: RoleDef<WitchOptions, WitchState> = {
  id: 'witch',
  name: 'Hexe',
  emoji: '🧪',
  team: 'village',
  description: 'Du hast Zaubertränke, jeden nur einmal im ganzen Spiel.',
  options: {
    heal: { kind: 'bool', label: 'Heiltrank', hint: 'Rettet das Opfer der Werwölfe', default: true },
    poison: { kind: 'bool', label: 'Gifttrank', hint: 'Tötet einen Spieler deiner Wahl', default: true },
  },
  defaults: { heal: true, poison: true },
  describeOptions: o => (o.heal && o.poison ? 'Du hast einen Heiltrank und einen Gifttrank.' : o.heal ? 'Du hast nur einen Heiltrank.' : o.poison ? 'Du hast nur einen Gifttrank.' : null),
  init: o => ({ heal: o.heal, poison: o.poison }),
  nightOrder: 40,
  script: o => {
    if (!o.heal && !o.poison) return [];
    const body: Beat[] = [];
    if (o.heal) body.push({ t: 'awake', id: 'witch.heal', kind: 'yesNo', actor: { role: 'witch' }, extraMs: 1500 });
    if (o.poison) body.push({ t: 'say', key: 'witch.poisonQ' }, { t: 'awake', id: 'witch.poison', kind: 'yesNoPick', actor: { role: 'witch' } });

    return wakeBlock({ role: 'witch', cue: 'witch', wake: o.heal ? 'wake' : 'wakePlain', sleep: 'sleep', body });
  },
  act: {
    heal: async ({ state, pending, ui }) => {
      const attack = pending.find(i => i.k === 'attack');
      if (!attack || attack.k !== 'attack') {
        await ui.show({ kind: 'text', text: 'Heute Nacht gibt es kein Opfer.' }, 2500);

        return [];
      }
      const card: Card = { kind: 'player', player: attack.target, label: 'Opfer der Werwölfe' };
      if (!state.heal) {
        await ui.show(card, 2000);
        await ui.show({ kind: 'text', text: 'Dein Heiltrank ist verbraucht.' }, 2000);

        return [];
      }
      if (!(await ui.yesNo({ prompt: 'Heiltrank geben?', card }))) return [];
      state.heal = false;

      return [{ k: 'protect', target: attack.target, by: { role: 'witch' } }];
    },
    poison: async ({ state, players, self, ui }) => {
      if (!state.poison) {
        await ui.show({ kind: 'text', text: 'Dein Gifttrank ist verbraucht.' }, 2500);

        return [];
      }
      if (!(await ui.yesNo({ prompt: 'Gifttrank einsetzen?' }))) return [];
      const [target] = await ui.pick({ prompt: 'Wen vergiftest du?', candidates: aliveExcept(players, self) });
      if (target === undefined) return [];
      state.poison = false;

      return [{ k: 'kill', target, by: { role: 'witch' } }];
    },
  },
  lines: {
    grusel: {
      wake: ['Die Hexe erwacht. | Ich zeige dir, wen die Werwölfe heute Nacht gewählt haben.', 'In ihrer Hütte brodelt der Kessel. | Hexe, erwache. | Ich zeige dir das Opfer dieser Nacht.'],
      wakePlain: ['Die Hexe erwacht.', 'In ihrer Hütte brodelt der Kessel. | Hexe, erwache.'],
      poisonQ: ['Willst du deinen Gifttrank einsetzen? | Dann wähle jetzt.', 'Und dein Gift, Hexe? | Wenn du es benutzen willst, wähle jetzt.'],
      sleep: ['Die Hexe schläft wieder ein.', 'Der Kessel verstummt. | Die Hexe schließt die Augen.'],
    },
    maerchen: {
      wake: ['Tief im Wald erwachte die alte Hexe. | Ich zeige dir, wen die Werwölfe gewählt haben.', 'Die Hexe erwacht. | Ich zeige dir, wen die Werwölfe heute Nacht gewählt haben.'],
      wakePlain: ['Tief im Wald erwachte die alte Hexe.'],
      poisonQ: ['Und die Hexe griff nach dem dunklen Fläschchen. | Willst du dein Gift einsetzen? | Dann wähle jetzt.'],
      sleep: ['Und die Hexe legte sich wieder schlafen.', 'Die Hexe schläft wieder ein.'],
    },
    kinder: {
      wake: ['Die Hexe wacht auf. | Ich zeige dir, wen sich die Wölfe geschnappt haben.'],
      wakePlain: ['Die Hexe wacht auf.'],
      poisonQ: ['Möchtest du deinen Schlaftrank benutzen? | Dann such jetzt jemanden aus.'],
      sleep: ['Die Hexe schläft wieder ein.'],
    },
  },
};
