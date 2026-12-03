<script lang="ts">
  /* All night screens. The narration line sits small at the top; the one key fact fills the middle. */
  import type { Screen } from '../../app/screen.svelte';
  import { ui } from '../../app/screen.svelte';
  import type { Player } from '../../engine/types';
  import BigText from '../BigText.svelte';
  import CardView from '../CardView.svelte';
  import Choice from '../Choice.svelte';

  let { screen, players }: { screen: Screen; players: readonly Player[] } = $props();

  // ghost windows look like a choice: a slowly changing name, same brightness
  let ghostIndex = $state(0);
  $effect(() => {
    if (screen.kind !== 'ghost') return;
    const t = setInterval(() => (ghostIndex = ghostIndex + 1), 2000);

    return () => clearInterval(t);
  });
</script>

<section class="night">
  <p class="narration top">{ui.narration}</p>
  <div class="middle">
    {#if screen.kind === 'pick'}
      {#key screen}
        <Choice prompt={screen.prompt} candidates={screen.candidates} count={screen.count} done={screen.done} />
      {/key}
    {:else if screen.kind === 'yesNo'}
      <div class="yesno">
        {#if screen.card}<CardView card={screen.card} {players} />{/if}
        <BigText text={screen.prompt} max={0.14} />
        <div class="actions">
          <button class="btn" data-yn-yes onclick={() => screen.kind === 'yesNo' && screen.done(true)}>Ja</button>
          <button class="btn ghost" data-yn-no onclick={() => screen.kind === 'yesNo' && screen.done(false)}>Nein</button>
        </div>
      </div>
    {:else if screen.kind === 'card'}
      <CardView card={screen.card} {players} />
    {:else if screen.kind === 'eyesClosed'}
      <BigText text="Fertig – Augen zu" max={0.14} />
    {:else if screen.kind === 'ghost'}
      {@const c = screen.candidates[ghostIndex % Math.max(1, screen.candidates.length)]}
      <BigText text={c?.label ?? '…'} />
    {:else}
      <div class="moon" aria-hidden="true"></div>
    {/if}
  </div>
  <p class="muted bottom">Nacht {ui.night}</p>
</section>

<style>
  .night { min-height: 100dvh; display: grid; grid-template-rows: auto 1fr auto; gap: 2vmin; padding: 3vmin var(--edge); }
  .top { margin: 0; }
  .middle { display: flex; align-items: center; justify-content: center; }
  .bottom { margin: 0; text-align: center; font-size: 14px; }
  .yesno { display: flex; flex-direction: column; align-items: center; gap: 2vmin; width: 100%; }
  .actions { display: flex; gap: 12px; }
  .actions .btn { min-width: 120px; }
  .moon { width: 28vmin; height: 28vmin; border-radius: 50%; background: radial-gradient(circle at 38% 35%, #f4ecd2, #b9b29a 75%); box-shadow: 0 0 9vmin 2vmin rgba(244, 236, 210, .25); }
</style>
