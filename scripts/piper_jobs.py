"""Synthesize a list of phrases with Piper, loading each voice model only once.

Usage: uvx --from piper-tts python scripts/piper_jobs.py jobs.json
jobs.json: [{"model": path, "speaker": int, "length_scale": float, "text": str, "out": path}, ...]
"""
import json
import sys
import wave

from piper_tts import PiperVoice, SynthesisConfig


def main(path: str) -> None:
    with open(path, encoding='utf-8') as f:
        jobs = json.load(f)
    voices: dict[str, PiperVoice] = {}
    for i, job in enumerate(jobs, 1):
        voice = voices.get(job['model'])
        if voice is None:
            voice = voices[job['model']] = PiperVoice.load(job['model'])
        config = SynthesisConfig(speaker_id=job['speaker'], length_scale=job['length_scale'])
        with wave.open(job['out'], 'wb') as wav:
            voice.synthesize_wav(job['text'], wav, syn_config=config)
        if i % 25 == 0 or i == len(jobs):
            print(f'{i}/{len(jobs)}', flush=True)


if __name__ == '__main__':
    main(sys.argv[1])
