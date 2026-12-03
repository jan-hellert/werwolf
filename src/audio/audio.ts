/* Audio port of the app. Phase 2 uses a silent stand-in that only waits as long as the line would
   take; phase 4 replaces it with pre-rendered clips and the Web Audio ambience. */
import type { Line } from '../engine/game';
import type { CueId, LayerId } from '../engine/types';

export type Bed = 'night' | 'day' | null;

export interface AudioOut {
  /** unlock on a user gesture (iOS) */
  unlock(): void;
  /** plays the cue, waits until it has faded, then speaks the line */
  say(line: Line, cue?: CueId): Promise<void>;
  cue(id: CueId): Promise<void>;
  layer(id: LayerId, on: boolean): void;
  bed(bed: Bed): void;
  tick(): void;
  stop(): void;
}

const PAUSE_MS = 650;

/** estimated speaking time of a line, used until real clips exist */
export function estimateMs(text: string): number {
  const parts = text.split('|').filter(p => p.trim());

  return parts.reduce((ms, p) => ms + p.trim().length * 70, 0) + Math.max(0, parts.length - 1) * PAUSE_MS;
}

export function silentAudio(sleep: (ms: number) => Promise<void>): AudioOut {
  return {
    unlock: () => {},
    say: line => sleep(estimateMs(line.text)),
    cue: async () => {},
    layer: () => {},
    bed: () => {},
    tick: () => {},
    stop: () => {},
  };
}
