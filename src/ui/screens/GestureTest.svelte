<script lang="ts">
  /* Gesture practice and tuning (replaces the separate test page of the first version):
     live preview, recognition stats, practice choices with timing, and a quiet test that counts
     false alarms while nobody is supposed to gesture. Settings are the game's own. */
  import { onDestroy, onMount } from 'svelte';
  import { saveSettings, settings } from '../../app/settings.svelte';
  import { attachPreview, cam, onGesture, startCamera } from '../../camera/camera.svelte';
  import Choice from '../Choice.svelte';

  let { done }: { done: () => void } = $props();

  let slot: HTMLDivElement;
  const names = $derived(settings.names.length >= 3 ? settings.names : ['Anna', 'Ben', 'Cleo', 'Dirk', 'Eva', 'Finn']);
  let round = $state(0);
  let practicing = $state(false);
  let roundStart = 0;
  let times: number[] = $state([]);
  let last = $state('');
  let quiet = $state(false);
  let quietStart = $state(0);
  let falseAlarms = $state(0);
  let now = $state(performance.now());

  onMount(() => {
    startCamera();
    const give = attachPreview(slot);
    const t = setInterval(() => (now = performance.now()), 500);

    return () => { give(); clearInterval(t); };
  });
  onDestroy(onGesture(e => {
    last = e.gesture === 'Thumb_Up' ? '👍' : '✋';
    if (quiet) falseAlarms++;
  }));

  function practice() {
    quiet = false;
    practicing = true;
    roundStart = performance.now();
    round++;
  }

  const avg = $derived(times.length ? (times.reduce((a, b) => a + b, 0) / times.length / 1000).toFixed(1).replace('.', ',') : '–');
  const quietMin = $derived(quiet ? Math.max(0, (now - quietStart) / 60000) : 0);
</script>

<section class="test">
  <div class="left">
    <h2>Gesten testen</h2>
    <div class="preview" bind:this={slot}></div>
    <p class="stats">
      {#if cam.live}Kamera an · {cam.fps} Bilder/s · {cam.hands} {cam.hands === 1 ? 'Hand' : 'Hände'} · zuletzt {last || '–'}
      {:else if cam.error}Kamera: {cam.error}{:else}Kamera startet …{/if}
    </p>
    <p class="stats">Treffer {times.length} · Ø {avg} s bis zur Wahl{#if quiet} · Ruhetest: {falseAlarms} Fehlalarme in {quietMin.toFixed(1).replace('.', ',')} min{/if}</p>
    <label class="slider">Name wechselt alle <b>{(settings.scanMs / 1000).toFixed(2).replace('.', ',')} s</b>
      <input type="range" min="1000" max="4000" step="250" bind:value={settings.scanMs} onchange={saveSettings} /></label>
    <label class="slider">Geste halten <b>{(settings.holdMs / 1000).toFixed(1).replace('.', ',')} s</b>
      <input type="range" min="300" max="2000" step="100" bind:value={settings.holdMs} onchange={saveSettings} /></label>
    <label class="slider">Mindest-Sicherheit <b>{Math.round(settings.minScore * 100)} %</b>
      <input type="range" min="0.3" max="0.95" step="0.05" bind:value={settings.minScore} onchange={saveSettings} /></label>
    <div class="buttons">
      <button class="btn" onclick={practice}>Probe-Wahl</button>
      <button class="btn ghost" onclick={() => { practicing = false; quiet = true; quietStart = performance.now(); falseAlarms = 0; }}>Ruhetest</button>
      <button class="btn ghost" onclick={done}>Zurück</button>
    </div>
  </div>
  <div class="right">
    {#if practicing}
      {#key round}
        <Choice prompt="Wähle einen Namen" candidates={names.map((label, id) => ({ id, label }))} done={() => { times = [...times, performance.now() - roundStart]; practicing = false; }} />
      {/key}
    {:else if quiet}
      <p class="big">Ruhetest läuft – alle sitzen normal, niemand macht eine Geste.</p>
    {:else}
      <p class="muted">„Probe-Wahl“ zeigt die Namen wie nachts. „Ruhetest“ zählt Gesten, die erkannt werden, obwohl niemand eine macht.</p>
    {/if}
  </div>
</section>

<style>
  .test { min-height: 100dvh; display: grid; grid-template-columns: minmax(260px, 1fr) 1.4fr; gap: 3vmin; padding: 3vmin var(--edge); }
  .left { display: flex; flex-direction: column; gap: 8px; }
  .right { display: flex; align-items: center; justify-content: center; }
  h2 { margin: 0; font-family: var(--serif); font-weight: 400; font-size: 28px; }
  .preview { aspect-ratio: 4 / 3; width: 100%; border-radius: 12px; overflow: hidden; background: #000; }
  .stats { margin: 0; font-size: 15px; color: var(--muted); }
  .slider { display: block; color: var(--muted); font-size: 15px; }
  .slider b { color: var(--ink); }
  .slider input { width: 100%; }
  .buttons { display: flex; flex-wrap: wrap; gap: 8px; }
  .big { font-size: clamp(20px, 5vmin, 34px); text-align: center; }
  @media (orientation: portrait) { .test { grid-template-columns: 1fr; } }
</style>
