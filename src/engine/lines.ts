/* Narrator lines: role lines are namespaced as "<roleId>.<key>", shared lines as "common.<key>".
   The only placeholders allowed anywhere are {a} and {b}: codeword slots. Player names are never
   spoken (they are shown on screen), so the whole line set can be pre-rendered as audio. */
import { COMMON_LINES } from '../lines/common';
import { allRoles } from './registry';
import type { Rng } from './rng';
import type { LineTable, Style } from './types';
import { STYLES } from './types';

export type LineIndex = Record<Style, Record<string, readonly string[]>>;

export function lineIndex(): LineIndex {
  const out = Object.fromEntries(STYLES.map(s => [s, {} as Record<string, readonly string[]>])) as LineIndex;
  const add = (ns: string, table: LineTable) => {
    for (const s of STYLES) for (const [k, v] of Object.entries(table[s])) out[s][`${ns}.${k}`] = v;
  };
  add('common', COMMON_LINES);
  for (const r of allRoles()) if (r.lines) add(r.id, r.lines);

  return out;
}

export function variants(index: LineIndex, style: Style, key: string): readonly string[] {
  const v = index[style][key] ?? index.grusel[key];
  if (!v?.length) throw new Error(`missing line "${key}"`);

  return v;
}

/** Text of one variant with codewords filled in; "|" pauses are kept for the voice layer. */
export function fillLine(text: string, words: readonly string[] = []): string {
  return text.replace(/\{([ab])\}/g, (_, k: string) => words[k === 'a' ? 0 : 1] ?? '');
}

export const shownText = (text: string) => text.replace(/\s*\|\s*/g, ' ').trim();

/** Picks variants at random, never the same one twice in a row per key. The picks depend only on
    the sequence of keys asked for, which is public, so they cannot leak hidden state. */
export class VariantPicker {
  private last = new Map<string, number>();

  constructor(private readonly rng: Rng) {}

  pick(key: string, count: number): number {
    if (count <= 1) return 0;
    const prev = this.last.get(key);
    const options = [...Array(count).keys()].filter(i => i !== prev);
    const v = this.rng.pick(options);
    this.last.set(key, v);

    return v;
  }
}
