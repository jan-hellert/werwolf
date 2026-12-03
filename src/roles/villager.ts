import type { RoleDef } from '../engine/types';

export const villager: RoleDef = {
  id: 'villager',
  name: 'Dorfbewohner',
  emoji: '🧑‍🌾',
  team: 'village',
  description: 'Keine besondere Fähigkeit – nur deine Menschenkenntnis. Finde die Werwölfe und stimme sie aus dem Dorf.',
  max: 20,
  options: {},
  defaults: {},
};
