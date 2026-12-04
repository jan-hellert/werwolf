<script lang="ts">
  /* Before night 1: stand the phone sideways at the table edge, camera towards the players.
     Live preview with hand dots; at night the preview is hidden. */
  import { onMount } from 'svelte';
  import { attachPreview, cam, startCamera } from '../../camera/camera.svelte';

  let { done }: { done: () => void } = $props();
  let slot: HTMLDivElement;

  onMount(() => attachPreview(slot));
</script>

<section class="aim">
  <div class="text">
    <h2>Handy quer an den Tischrand stellen</h2>
    <p class="muted">Kamera zur Runde – alle sollten ihre Hand vor dem Körper im Bild haben. Nachts ist das Kamerabild aus.</p>
    {#if cam.live}
      <p>Zeig zum Test 👍 – die Punkte auf der Hand zeigen, dass sie erkannt wird. <span class="muted">({cam.hands} {cam.hands === 1 ? 'Hand' : 'Hände'})</span></p>
    {:else if cam.loading}
      <p class="muted">Kamera startet …</p>
    {:else if cam.error}
      <p>Kamera nicht verfügbar ({cam.error}). Ihr könnt trotzdem spielen – dann wird nachts angetippt.</p>
      <button class="btn ghost" onclick={() => startCamera()}>Kamera nochmal versuchen</button>
    {/if}
    <button class="btn" data-go onclick={done}>Die erste Nacht beginnt</button>
  </div>
  <div class="preview" bind:this={slot}></div>
</section>

<style>
  .aim { min-height: 100dvh; display: grid; grid-template-columns: 1fr 1fr; gap: 3vmin; align-items: center; padding: 3vmin var(--edge); }
  .text { display: flex; flex-direction: column; gap: 1.5vmin; align-items: flex-start; }
  h2 { margin: 0; font-family: var(--serif); font-weight: 400; font-size: clamp(22px, 6vmin, 40px); }
  p { margin: 0; }
  .preview { aspect-ratio: 4 / 3; width: 100%; border-radius: 16px; overflow: hidden; background: #000; }
  @media (orientation: portrait) { .aim { grid-template-columns: 1fr; } }
</style>
