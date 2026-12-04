/* Narrator voice per style for the pre-rendered clips. Changing a value re-renders that style's
   clips (file names are hashes of text + voice settings). Models: rhasspy/piper-voices (German). */
import type { Style } from '../src/engine/types';

export interface VoiceConfig {
  model: string; // file name in .piper/voices without .onnx
  speaker: number;
  lengthScale: number; // > 1 = slower
  filter: string; // ffmpeg filters before loudness normalisation, '' = none
  reverb: number; // runtime reverb send (0–1)
}

export const VOICES: Record<Style, VoiceConfig> = {
  grusel: { model: 'de_DE-thorsten-high', speaker: 0, lengthScale: 1.1, filter: '', reverb: 0.25 },
  maerchen: { model: 'de_DE-thorsten-high', speaker: 0, lengthScale: 1.15, filter: '', reverb: 0.1 },
  kinder: { model: 'de_DE-thorsten-high', speaker: 0, lengthScale: 1.05, filter: '', reverb: 0 },
};

/** pause for "|" in a line, ms */
export const GAP_MS = 650;
