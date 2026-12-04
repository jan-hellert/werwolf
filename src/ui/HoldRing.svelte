<script lang="ts">
  /* Big hold ring: fills while a gesture is held, amber for 👍, red for ✋. Read from across the table. */
  import { cam } from '../camera/camera.svelte';

  let { since = 0 }: { since?: number } = $props();

  const R = 42, C = 2 * Math.PI * R;
  // a gesture that started before this choice never counts, so don't show progress for it either
  const active = $derived(cam.holding !== null && cam.progress > 0 && cam.since >= since);
</script>

<div class="ring" class:palm={cam.holding === 'Open_Palm'} aria-hidden="true">
  <svg viewBox="0 0 100 100">
    <circle class="bg" cx="50" cy="50" r={R} />
    <circle class="fg" cx="50" cy="50" r={R} stroke-dasharray={C} stroke-dashoffset={C * (1 - (active ? cam.progress : 0))} />
  </svg>
  <span>{active ? (cam.holding === 'Open_Palm' ? '✋' : '👍') : ''}</span>
</div>

<style>
  .ring { position: relative; width: 20vmin; height: 20vmin; flex: none; }
  svg { width: 100%; height: 100%; transform: rotate(-90deg); }
  circle { fill: none; stroke-width: 9; }
  .bg { stroke: var(--line); }
  .fg { stroke: var(--accent); stroke-linecap: round; }
  .palm .fg { stroke: var(--evil); }
  span { position: absolute; inset: 0; display: grid; place-items: center; font-size: 9vmin; }
</style>
