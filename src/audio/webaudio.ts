/* The app's single audio system: pre-rendered narrator clips and procedural ambience share one
   AudioContext. On iOS, speechSynthesis interrupts all page media (camera video, Web Audio); with
   everything in Web Audio there is nothing left to interrupt, and the ambience can be ducked under
   the voice instead of falling silent. */
import { settings } from '../app/settings.svelte';
import type { Line } from '../engine/game';
import type { CueId, LayerId, Style } from '../engine/types';
import { estimateMs, type AudioOut, type Bed } from './audio';
import { BEDS, CUES, heartbeat, impulse, noiseBuffer, stopLayer, tick, type Graph, type Layer } from './sounds';

/** public/voice/manifest.json, written by scripts/voice.ts */
export interface VoiceManifest {
  gapMs: number;
  fx: Partial<Record<Style, { reverb: number }>>;
  styles: Partial<Record<Style, Record<string, { parts: ({ f: string; ms: number } | { slot: 'a' | 'b' })[] }[]>>>;
  words: Partial<Record<Style, Record<string, { f: string; ms: number }>>>;
}

const BASE = `${import.meta.env.BASE_URL}voice/`;

export function webAudio(): AudioOut {
  let g: (Graph & { master: GainNode; voice: GainNode; fxBus: GainNode; voiceVerb: GainNode }) | null = null;
  let manifest: VoiceManifest | null = null;
  let bed: Layer | null = null, bedName: Bed = null, heart: Layer | null = null;
  const buffers = new Map<string, Promise<AudioBuffer | null>>();
  let speaking = 0;

  const manifestReady: Promise<void> = fetch(`${BASE}manifest.json`).then(r => (r.ok ? r.json() : null)).then(m => { manifest = m; }).catch(() => {});

  /** decode every clip of the chosen style ahead of time, so no line waits for the network */
  const preload = () => manifestReady.then(() => {
    const style = settings.style;
    const files = new Set<string>();
    for (const variants of Object.values(manifest?.styles[style] ?? {})) for (const v of variants) for (const p of v.parts) if ('f' in p) files.add(p.f);
    for (const w of Object.values(manifest?.words[style] ?? {})) files.add(w.f);
    for (const f of files) void buffer(f);
  });

  const init = () => {
    if (g) return g;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    try {
      // iOS: play even with the silent switch on (we no longer use speechSynthesis, which conflicted)
      const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
      if (s) s.type = 'playback';
    } catch { /* older Safari */ }
    const ctx = new AC();
    const master = ctx.createGain();
    master.connect(ctx.destination);
    const fxBus = ctx.createGain(); // ambience + cues, ducked under the voice
    fxBus.connect(master);
    const voice = ctx.createGain();
    voice.connect(master);
    const conv = ctx.createConvolver();
    conv.buffer = impulse(ctx, 3, 2.4);
    const wet = ctx.createGain();
    wet.gain.value = 0.45;
    conv.connect(wet);
    wet.connect(master);
    const voiceVerb = ctx.createGain(); // voice → reverb send (per style)
    voiceVerb.gain.value = 0;
    voiceVerb.connect(conv);
    g = { ctx, out: fxBus, verb: conv, white: noiseBuffer(ctx, 2, false), brown: noiseBuffer(ctx, 6, true), master, voice, fxBus, voiceVerb };
    applyVolume();
    // resume after interruptions (calls, other apps); harmless when running
    document.addEventListener('visibilitychange', () => { if (!document.hidden) ctx.resume().catch(() => {}); });

    return g;
  };

  const applyVolume = () => {
    if (!g) return;
    g.fxBus.gain.setTargetAtTime(settings.sound ? settings.volume * (speaking ? 0.35 : 1) : 0, g.ctx.currentTime, speaking ? 0.12 : 0.6);
  };

  const buffer = (file: string): Promise<AudioBuffer | null> => {
    const ctx = init().ctx;
    if (!buffers.has(file)) {
      buffers.set(file, fetch(BASE + file).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).catch(() => null));
    }

    return buffers.get(file)!;
  };

  const play = (buf: AudioBuffer, at: number): number => {
    const src = g!.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(g!.voice);
    src.connect(g!.voiceVerb);
    src.start(at);

    return at + buf.duration;
  };

  const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

  const cueNow = (id: CueId): number => (g && settings.sound && g.ctx.state === 'running' ? CUES[id](g, g.ctx.currentTime + 0.03) : 0);

  return {
    unlock: () => {
      const c = init().ctx;
      c.resume().catch(() => {});
      void preload();
    },

    async say(line: Line, cue?: CueId) {
      init();
      const wait = cue ? cueNow(cue) : 0;
      if (wait) await sleep(wait);
      const style = settings.style;
      const entry = manifest?.styles[style]?.[line.key]?.[line.variant];
      if (!entry || g!.ctx.state !== 'running') {
        await sleep(estimateMs(line.text)); // no clip yet: the text is on screen, keep the timing
        return;
      }
      const files = entry.parts.map(p => ('slot' in p ? manifest!.words[style]?.[line.words[p.slot === 'a' ? 0 : 1] ?? '']?.f : p.f));
      const bufs = await Promise.all(files.map(f => (f ? buffer(f) : Promise.resolve(null))));
      g!.voiceVerb.gain.value = manifest?.fx[style]?.reverb ?? 0;
      speaking++;
      applyVolume();
      let t = g!.ctx.currentTime + 0.05;
      for (const b of bufs) if (b) t = play(b, t);
      await sleep((t - g!.ctx.currentTime) * 1000);
      speaking--;
      applyVolume();
    },

    async cue(id) {
      const wait = cueNow(id);
      if (wait) await sleep(wait);
    },

    layer(id: LayerId, on: boolean) {
      if (!g || id !== 'heart') return;
      if (on && settings.sound) heart = heartbeat(g);
      else {
        stopLayer(g, heart, 1.5);
        heart = null;
      }
    },

    bed(name: Bed) {
      if (!g || name === bedName) return;
      stopLayer(g, bed, 3);
      bed = null;
      bedName = name;
      if (name && settings.sound) bed = BEDS[name](g);
    },

    tick() {
      if (g && settings.sound) tick(g, g.ctx.currentTime + 0.02);
    },

    stop() {
      if (!g) return;
      stopLayer(g, bed, 0.5);
      stopLayer(g, heart, 0.5);
      bed = heart = null;
      bedName = null;
    },
  };
}
