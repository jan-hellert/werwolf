/* Persisted settings (localStorage). Reactive via Svelte runes. */
import type { Style } from '../engine/types';

export interface Settings {
  names: string[];
  roles: Record<string, number>; // special roles and counts (villagers fill up)
  options: Record<string, Record<string, unknown>>;
  style: Style;
  discussionMin: number;
  scanMs: number; // how long each name stays lit
  holdMs: number; // how long a gesture must be held
  minScore: number; // minimum gesture confidence
  moonlight: boolean;
  sound: boolean;
  volume: number;
}

const KEY = 'ww2-settings';
const DEFAULTS: Settings = {
  names: [],
  roles: { wolf: 2, seer: 1, witch: 1, hunter: 1, cupid: 1 },
  options: {},
  style: 'grusel',
  discussionMin: 3,
  scanMs: 2000,
  holdMs: 700,
  minScore: 0.6,
  moonlight: true,
  sound: true,
  volume: 0.6,
};

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);

    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : structuredClone(DEFAULTS);
  } catch {
    return structuredClone(DEFAULTS);
  }
}

export const settings: Settings = $state(load());

export function saveSettings(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify($state.snapshot(settings)));
  } catch {
    // private mode or full storage: settings just are not remembered
  }
}
