<script lang="ts">
  /* Before night 1: stand the phone sideways at the table edge, camera towards the players.
     Phase 3 adds the live camera preview here. */
  let { done }: { done: () => void } = $props();
</script>

<section class="aim">
  <div class="phone" aria-hidden="true">📱</div>
  <h2>Handy quer an den Tischrand stellen</h2>
  <p class="muted">Kamera zur Runde – alle sollten ihre Hand vor dem Körper im Bild haben. Nachts ist das Kamerabild aus.</p>
  <button class="btn" data-go onclick={done}>Die erste Nacht beginnt</button>
</section>

<style>
  .aim { min-height: 100dvh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2vmin; padding: 3vmin var(--edge); text-align: center; }
  .phone { font-size: 18vmin; transform: rotate(90deg); }
  h2 { margin: 0; font-family: var(--serif); font-weight: 400; font-size: clamp(24px, 7vmin, 44px); }
  p { max-width: 36em; margin: 0; }
</style>
