<script lang="ts">
  /* Text that fills the available width, for reading across the table.
     Sizes are fractions of the viewport's short side (vmin): max .34 gives ~15 mm capitals on a
     6.1" phone in landscape. Text width is linear in font size, so one measurement is enough. */
  import { onMount } from 'svelte';

  let { text, max = 0.34, min = 0.07, tone = 'ink' }: { text: string; max?: number; min?: number; tone?: 'ink' | 'accent' | 'good' | 'evil' } = $props();

  let box: HTMLDivElement;
  let span: HTMLSpanElement;
  let size = $state(0);

  function fit() {
    if (!box || !span) return;
    const vmin = Math.min(window.innerWidth, window.innerHeight);
    const maxPx = max * vmin;
    span.style.fontSize = `${maxPx}px`;
    const width = span.scrollWidth;
    const avail = box.clientWidth;
    size = Math.max(min * vmin, Math.min(maxPx, width > 0 ? maxPx * (avail / width) * 0.98 : maxPx));
    span.style.fontSize = `${size}px`;
  }

  $effect(() => {
    void text;
    fit();
  });

  onMount(() => {
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    document.fonts?.ready.then(fit);

    return () => ro.disconnect();
  });
</script>

<div class="big" bind:this={box} data-big>
  <span bind:this={span} class={tone}>{text}</span>
</div>

<style>
  .big { width: 100%; text-align: center; overflow: hidden; }
  span { display: inline-block; white-space: nowrap; font-weight: 700; line-height: 1.05; letter-spacing: .01em; }
  .accent { color: var(--accent); }
  .good { color: var(--good); }
  .evil { color: var(--evil); }
</style>
