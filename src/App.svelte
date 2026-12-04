<script lang="ts">
  import './ui/theme.css';
  import './roles';
  import { silentAudio, type AudioOut } from './audio/audio';
  import { newGame, playGame } from './app/flow';
  import { sleep } from './app/nightIO';
  import { ui } from './app/screen.svelte';
  import { startCamera } from './camera/camera.svelte';
  import GestureTest from './ui/screens/GestureTest.svelte';
  import type { Game } from './engine/game';
  import Aim from './ui/screens/Aim.svelte';
  import Day from './ui/screens/Day.svelte';
  import Night from './ui/screens/Night.svelte';
  import Reveal from './ui/screens/Reveal.svelte';
  import Setup from './ui/screens/Setup.svelte';

  const audio: AudioOut = silentAudio(sleep);
  let game: Game | null = $state(null);

  $effect(() => {
    document.documentElement.classList.toggle('light', ui.light);
    document.documentElement.classList.toggle('sun', ui.sun && !ui.light);
  });

  function start() {
    audio.unlock();
    startCamera(); // needs this tap as user gesture; runs while roles are revealed
    game = newGame();
    playGame(game, audio).then(() => {
      game = null;
      ui.sun = false;
      ui.light = false;
      ui.narration = '';
      ui.screen = { kind: 'setup' };
    });
  }

  function restart() {
    if (confirm('Laufendes Spiel abbrechen?')) location.reload();
  }

  const s = $derived(ui.screen);
</script>

{#if s.kind === 'setup'}
  <Setup {start} />
{:else if s.kind === 'gestureTest'}
  <GestureTest done={() => (ui.screen = { kind: 'setup' })} />
{:else if s.kind === 'pass' || s.kind === 'reveal'}
  <Reveal screen={s} />
{:else if s.kind === 'aim'}
  <Aim done={s.done} />
{:else if s.kind === 'deaths' || s.kind === 'dayPick' || s.kind === 'day' || s.kind === 'message' || s.kind === 'end'}
  <Day screen={s} />
{:else}
  <Night screen={s} players={game?.players ?? []} />
{/if}

{#if game}
  <button class="restart" aria-label="Spiel abbrechen" onclick={restart}>✕</button>
{/if}

<style>
  .restart { position: fixed; top: max(8px, env(safe-area-inset-top)); right: max(8px, env(safe-area-inset-right)); width: 36px; height: 36px; border-radius: 50%; border: 1px solid var(--line); background: transparent; color: var(--muted); font-size: 16px; cursor: pointer; opacity: .6; }
</style>
