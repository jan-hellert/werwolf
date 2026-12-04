<script lang="ts">
  /* Night choice of one or two players.
     With the camera: names light up in turn (huge), 👍 proposes the name that was lit when the thumb
     went up (compensates reaction time), hand down + 👍 again confirms, ✋ or 10 s cancel.
     Without the camera, or as a fallback: tap a chip, then Ja. */
  import { onDestroy } from 'svelte';
  import type { Candidate } from '../app/screen.svelte';
  import { settings } from '../app/settings.svelte';
  import { cam, onGesture } from '../camera/camera.svelte';
  import type { PlayerId } from '../engine/types';
  import BigText from './BigText.svelte';
  import HoldRing from './HoldRing.svelte';

  let { prompt, candidates, count = 1, done }: { prompt: string; candidates: Candidate[]; count?: 1 | 2; done: (ids: PlayerId[]) => void } = $props();

  const CONFIRM_TIMEOUT = 10_000;
  const started = performance.now();

  let chosen: PlayerId[] = $state([]);
  let proposed: Candidate | null = $state(null);
  let proposedAt = 0;
  let scanStart = $state(started);
  let now = $state(started);

  const remaining = $derived(candidates.filter(c => !chosen.includes(c.id)));
  const idxAt = (t: number) => (remaining.length ? Math.floor(Math.max(0, t - scanStart) / settings.scanMs) % remaining.length : 0);
  const lit = $derived(remaining[idxAt(now)]);
  const barPct = $derived(((now - scanStart) % settings.scanMs) / settings.scanMs * 100);

  function propose(c: Candidate) {
    proposed = c;
    proposedAt = performance.now();
  }

  function cancel() {
    if (!proposed) return;
    const from = Math.max(0, remaining.indexOf(proposed) - 1);
    proposed = null;
    scanStart = performance.now() - from * settings.scanMs;
  }

  function confirm() {
    if (!proposed) return;
    chosen = [...chosen, proposed.id];
    proposed = null;
    scanStart = performance.now();
    if (chosen.length >= count) done(chosen);
  }

  const off = onGesture(e => {
    if (e.startedAt < started) return; // held from before this choice began
    if (!proposed && e.gesture === 'Thumb_Up') {
      const c = remaining[idxAt(e.startedAt)];
      if (c) propose(c);
    } else if (proposed && e.startedAt >= proposedAt - 50) {
      if (e.gesture === 'Thumb_Up') confirm();
      else cancel();
    }
  });
  onDestroy(off);

  $effect(() => {
    if (!cam.live) return;
    let raf = 0;
    const tick = () => {
      now = performance.now();
      if (proposed && now - proposedAt > CONFIRM_TIMEOUT) cancel();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(raf);
  });
</script>

<div class="choice" data-choice>
  <p class="prompt">{count === 2 && chosen.length === 1 ? 'Und nun den zweiten.' : prompt}</p>
  <div class="stage">
    <div class="name">
      {#if proposed}
        <BigText text={`${proposed.label}?`} tone="accent" max={0.3} />
      {:else if cam.live && lit}
        <BigText text={lit.label} max={0.3} />
      {:else}
        <BigText text="…" max={0.2} />
      {/if}
      {#if cam.live && !proposed}<div class="bar"><i style:width="{barPct}%"></i></div>{/if}
    </div>
    {#if cam.live}<HoldRing since={started} />{/if}
  </div>
  <p class="hint">
    {#if cam.live}{proposed ? 'Hand kurz runter – dann 👍 bestätigt, ✋ bricht ab' : '👍 Daumen hoch, wenn der richtige Name leuchtet'}{:else}Kamera aus – tippe den Namen an{/if}
  </p>
  {#if proposed}
    <div class="actions">
      <button class="btn" data-yes onclick={confirm}>Ja</button>
      <button class="btn ghost" data-no onclick={cancel}>Nein</button>
    </div>
  {/if}
  <div class="chips">
    {#each remaining as c (c.id)}
      <button class="chip" class:on={proposed?.id === c.id} data-chip onclick={() => propose(c)}>{c.label}</button>
    {/each}
  </div>
</div>

<style>
  .choice { display: flex; flex-direction: column; align-items: center; gap: 1.5vmin; width: 100%; }
  .prompt { margin: 0; font-size: clamp(18px, 5vmin, 32px); color: var(--muted); text-align: center; }
  .stage { width: 100%; display: flex; align-items: center; gap: 3vmin; }
  .name { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 1vmin; min-height: 32vmin; justify-content: center; }
  .bar { width: min(60%, 420px); height: 1.4vmin; min-height: 6px; border-radius: 99px; background: var(--line); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--accent); }
  .hint { margin: 0; color: var(--muted); font-size: clamp(15px, 3.6vmin, 22px); text-align: center; }
  .actions { display: flex; gap: 12px; }
  .actions .btn { min-width: 120px; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
  .chip { min-height: 40px; padding: 4px 14px; border-radius: 999px; border: 2px solid var(--line); background: transparent; color: var(--muted); font-size: 16px; cursor: pointer; }
  .chip.on { border-color: var(--accent); color: var(--ink); }
</style>
