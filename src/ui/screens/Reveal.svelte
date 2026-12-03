<script lang="ts">
  /* Role reveal while passing the phone: first "give the phone to X" (huge, read across the table),
     then the private card with role, options and secret codeword. */
  import type { Screen } from '../../app/screen.svelte';
  import BigText from '../BigText.svelte';

  let { screen }: { screen: Extract<Screen, { kind: 'pass' | 'reveal' }> } = $props();
</script>

{#if screen.kind === 'pass'}
  <section class="full">
    <p class="narration">Gib das Handy an</p>
    <BigText text={screen.name} tone="accent" />
    <p class="muted">Spieler {screen.index + 1} von {screen.total}. Die anderen schauen weg.</p>
    <button class="btn" data-show onclick={screen.done}>Ich bin {screen.name} – Rolle zeigen</button>
  </section>
{:else}
  <section class="full">
    <div class="role">
      <span class="emoji">{screen.emoji}</span>
      <BigText text={screen.role} max={0.18} tone={screen.team === 'wolf' ? 'evil' : 'ink'} />
    </div>
    <p class="desc">{screen.description}{#if screen.options} {screen.options}{/if}</p>
    <div class="word">
      <span class="muted">Dein geheimes Zeichen</span>
      <b>{screen.word}</b>
      <span class="muted small">Ruft der Erzähler nachts dein Zeichen, bist du gemeint. Verrate es niemandem.</span>
    </div>
    <button class="btn" data-hide onclick={screen.done}>Verstanden – verstecken</button>
  </section>
{/if}

<style>
  .full { min-height: 100dvh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2.5vmin; padding: 3vmin var(--edge); text-align: center; }
  .role { display: flex; align-items: center; gap: 3vmin; width: 100%; justify-content: center; }
  .role :global(.big) { width: auto; }
  .emoji { font-size: 16vmin; line-height: 1; }
  .desc { max-width: 40em; margin: 0; font-size: clamp(17px, 3.6vmin, 22px); }
  .word { display: flex; flex-direction: column; gap: 2px; }
  .word b { font-family: var(--serif); font-weight: 400; font-size: clamp(30px, 9vmin, 56px); color: var(--accent); }
  .small { font-size: 14px; }
</style>
