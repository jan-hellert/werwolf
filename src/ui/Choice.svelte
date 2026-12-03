<script lang="ts">
  /* Night choice of one or two players. The highlighted name is shown huge; tapping a chip is the
     fallback when the camera is off (phase 3 adds the gesture scan on top of the same state). */
  import type { Candidate } from '../app/screen.svelte';
  import type { PlayerId } from '../engine/types';
  import BigText from './BigText.svelte';

  let { prompt, candidates, count = 1, done }: { prompt: string; candidates: Candidate[]; count?: 1 | 2; done: (ids: PlayerId[]) => void } = $props();

  let chosen: PlayerId[] = $state([]);
  let proposed: Candidate | null = $state(null);

  const remaining = $derived(candidates.filter(c => !chosen.includes(c.id)));

  function confirm() {
    if (!proposed) return;
    chosen = [...chosen, proposed.id];
    proposed = null;
    if (chosen.length >= count) done(chosen);
  }
</script>

<div class="choice" data-choice>
  <p class="prompt">{count === 2 && chosen.length === 1 ? 'Und nun den zweiten.' : prompt}</p>
  <div class="stage">
    {#if proposed}
      <BigText text={`${proposed.label}?`} tone="accent" />
    {:else}
      <BigText text="…" max={0.2} />
    {/if}
  </div>
  {#if proposed}
    <div class="actions">
      <button class="btn" data-yes onclick={confirm}>Ja</button>
      <button class="btn ghost" data-no onclick={() => (proposed = null)}>Nein</button>
    </div>
  {/if}
  <div class="chips">
    {#each remaining as c (c.id)}
      <button class="chip" class:on={proposed?.id === c.id} data-chip onclick={() => (proposed = c)}>{c.label}</button>
    {/each}
  </div>
</div>

<style>
  .choice { display: flex; flex-direction: column; align-items: center; gap: 2vmin; width: 100%; }
  .prompt { margin: 0; font-size: clamp(18px, 5vmin, 32px); color: var(--muted); text-align: center; }
  .stage { width: 100%; min-height: 36vmin; display: flex; align-items: center; }
  .actions { display: flex; gap: 12px; }
  .actions .btn { min-width: 120px; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
  .chip { min-height: 44px; padding: 6px 14px; border-radius: 999px; border: 2px solid var(--line); background: transparent; color: var(--muted); font-size: 17px; cursor: pointer; }
  .chip.on { border-color: var(--accent); color: var(--ink); }
</style>
