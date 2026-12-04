<script lang="ts">
  /* Yes/no for a woken role: 👍 yes, ✋ no (camera), or tap. */
  import { onDestroy } from 'svelte';
  import { cam, onGesture } from '../camera/camera.svelte';
  import type { Card, Player } from '../engine/types';
  import BigText from './BigText.svelte';
  import CardView from './CardView.svelte';
  import HoldRing from './HoldRing.svelte';

  let { prompt, card, players, done }: { prompt: string; card?: Card; players: readonly Player[]; done: (yes: boolean) => void } = $props();

  const started = performance.now();
  let answered = false;
  const answer = (yes: boolean) => {
    if (answered) return;
    answered = true;
    done(yes);
  };
  onDestroy(onGesture(e => { if (e.startedAt >= started) answer(e.gesture === 'Thumb_Up'); }));
</script>

<div class="yesno">
  {#if card}<CardView {card} {players} />{/if}
  <div class="row">
    <BigText text={prompt} max={0.13} />
    {#if cam.live}<HoldRing since={started} />{/if}
  </div>
  <div class="actions">
    <button class="btn" data-yn-yes onclick={() => answer(true)}>{cam.live ? '👍 Ja' : 'Ja'}</button>
    <button class="btn ghost" data-yn-no onclick={() => answer(false)}>{cam.live ? '✋ Nein' : 'Nein'}</button>
  </div>
</div>

<style>
  .yesno { display: flex; flex-direction: column; align-items: center; gap: 1.5vmin; width: 100%; }
  .row { display: flex; align-items: center; gap: 3vmin; width: 100%; }
  .row :global(.big) { flex: 1; }
  .row :global(.ring) { width: 14vmin; height: 14vmin; }
  .actions { display: flex; gap: 12px; }
  .actions .btn { min-width: 120px; }
</style>
