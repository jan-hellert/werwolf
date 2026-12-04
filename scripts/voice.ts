/* Renders every narrator line (all roles, all styles, all variants) and the codewords to MP3 clips in
   public/voice/, and writes public/voice/manifest.json. Only missing clips are rendered: file names
   are hashes of text + voice settings. Unreferenced clips are removed.

   Needs: uv (runs Piper), ffmpeg, voice models in .piper/voices (see scripts/voices.ts).
   Run: npm run voice */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import '../src/roles';
import type { VoiceManifest } from '../src/audio/webaudio';
import { lineIndex } from '../src/engine/lines';
import { STYLES, type Style } from '../src/engine/types';
import { CODEWORDS } from '../src/engine/words';
import { GAP_MS, VOICES, type VoiceConfig } from './voices';

const ROOT = new URL('..', import.meta.url).pathname;
const OUT = join(ROOT, 'public/voice');
const TMP = join(ROOT, '.piper/tmp');
const MODELS = join(ROOT, '.piper/voices');

const hash = (v: unknown) => createHash('sha1').update(JSON.stringify(v)).digest('hex').slice(0, 12);

/** TTS-friendly phrase: no dashes or stray punctuation at the edges */
const clean = (s: string) => s.replace(/\s*–\s*/g, ', ').replace(/^[\s,;:]+|[\s,;:]+$/g, '').replace(/\s+/g, ' ').trim();

interface Clip { file: string; phrases: string[]; cfg: VoiceConfig }

const clips = new Map<string, Clip>(); // file → clip
function clip(style: Style, text: string): string | null {
  const phrases = text.split('|').map(clean).filter(Boolean);
  if (!phrases.length) return null;
  const cfg = VOICES[style];
  const file = `${style}/${hash({ cfg, phrases, GAP_MS })}.mp3`;
  clips.set(file, { file, phrases, cfg });

  return file;
}

// 1) collect: lines split around codeword slots, pauses inside a part become silence
const index = lineIndex();
const manifest: VoiceManifest = { gapMs: GAP_MS, fx: {}, styles: {}, words: {} };
for (const style of STYLES) {
  manifest.fx[style] = { reverb: VOICES[style].reverb };
  const lines: NonNullable<VoiceManifest['styles'][Style]> = {};
  for (const [key, variants] of Object.entries(index[style])) {
    lines[key] = variants.map(text => ({
      parts: text.split(/(\{[ab]\})/).flatMap((piece): ({ f: string; ms: number } | { slot: 'a' | 'b' })[] => {
        const slot = piece.match(/^\{([ab])\}$/);
        if (slot) return [{ slot: slot[1] as 'a' | 'b' }];
        const file = clip(style, piece);

        return file ? [{ f: file, ms: 0 }] : [];
      }),
    }));
  }
  manifest.styles[style] = lines;
  manifest.words[style] = Object.fromEntries(CODEWORDS.map(w => [w, { f: clip(style, w)!, ms: 0 }]));
}

// 2) synthesize missing phrases with Piper (one process, each model loaded once)
mkdirSync(TMP, { recursive: true });
const missing = [...clips.values()].filter(c => !existsSync(join(OUT, c.file)));
const phraseWav = (c: Clip, p: string) => join(TMP, `${hash({ m: c.cfg.model, s: c.cfg.speaker, l: c.cfg.lengthScale, p })}.wav`);
const jobs = new Map<string, object>();
for (const c of missing) {
  for (const p of c.phrases) {
    const out = phraseWav(c, p);
    if (!existsSync(out)) jobs.set(out, { model: join(MODELS, `${c.cfg.model}.onnx`), speaker: c.cfg.speaker, length_scale: c.cfg.lengthScale, text: p, out });
  }
}
console.log(`${clips.size} clips, ${missing.length} to render, ${jobs.size} phrases to synthesize`);
if (jobs.size) {
  const jobFile = join(TMP, 'jobs.json');
  writeFileSync(jobFile, JSON.stringify([...jobs.values()]));
  execFileSync('uvx', ['--from', 'piper-tts', 'python', join(ROOT, 'scripts/piper_jobs.py'), jobFile], { stdio: 'inherit' });
}

// 3) assemble: phrases + silence gaps → filter → loudness → 24 kHz mono MP3
for (const style of STYLES) mkdirSync(join(OUT, style), { recursive: true });
const silence = join(TMP, `gap-${GAP_MS}.wav`);
if (!existsSync(silence)) execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=22050:cl=mono', '-t', String(GAP_MS / 1000), silence]);
for (const [i, c] of missing.entries()) {
  const inputs = c.phrases.flatMap((p, k) => (k ? [silence, phraseWav(c, p)] : [phraseWav(c, p)]));
  const args = ['-v', 'error', '-y', ...inputs.flatMap(f => ['-i', f])];
  const concat = `${inputs.map((_, k) => `[${k}:a]aresample=22050,aformat=channel_layouts=mono[i${k}]`).join(';')};${inputs.map((_, k) => `[i${k}]`).join('')}concat=n=${inputs.length}:v=0:a=1[c]`;
  const chain = `[c]${c.cfg.filter ? `${c.cfg.filter},` : ''}loudnorm=I=-16:TP=-1.5,aresample=24000,aformat=sample_fmts=s16:channel_layouts=mono[o]`;
  execFileSync('ffmpeg', [...args, '-filter_complex', `${concat};${chain}`, '-map', '[o]', '-b:a', '64k', join(OUT, c.file)]);
  if ((i + 1) % 50 === 0) console.log(`encoded ${i + 1}/${missing.length}`);
}

// 4) durations into the manifest, remove clips nobody references
const ms = (file: string) => Math.round(Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', join(OUT, file)]).toString()) * 1000);
const durations = new Map([...clips.keys()].map(f => [f, ms(f)]));
for (const style of STYLES) {
  for (const variants of Object.values(manifest.styles[style]!)) for (const v of variants) for (const p of v.parts) if ('f' in p) p.ms = durations.get(p.f)!;
  for (const w of Object.values(manifest.words[style]!)) w.ms = durations.get(w.f)!;
  for (const f of readdirSync(join(OUT, style))) if (!clips.has(`${style}/${f}`)) rmSync(join(OUT, style, f));
}
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest));
console.log(`manifest written: ${clips.size} clips`);
