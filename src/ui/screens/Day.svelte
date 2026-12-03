<script lang="ts">
  /* Day screens: deaths, day choices (vote, hunter), discussion timer, short messages, the end.
     Names and the timer are huge – everyone reads them from their seat. */
  import type { Screen } from '../../app/screen.svelte';
  import { ui } from '../../app/screen.svelte';
  import type { PlayerId } from '../../engine/types';
  import BigText from '../BigText.svelte';

  type DayScreen = Extract<Screen, { kind: 'deaths' | 'dayPick' | 'day' | 'message' | 'end' }>;
  let { screen }: { screen: DayScreen } = $props();

  let picked: PlayerId | null = $state(null);
  let left = $state(0);
  let running = $state(false);

  $effect(() => {
    if (screen.kind === 'day') {
      left = screen.minutes * 60;
      running = false;
    }
    picked = null;
  });

  $effect(() => {
    if (!running || screen.kind !== 'day') return;
    const s = screen;
    const t = setInterval(() => {
      left--;
      if (left === 30) s.onThirty();
      if (left > 0 && left <= 10) s.onTick();
      if (left <= 0) {
        running = false;
        s.onTimeUp();
      }
    }, 1000);

    return () => clearInterval(t);
  });

  const clock = $derived(`${Math.floor(Math.max(0, left) / 60)}:${String(Math.max(0, left) % 60).padStart(2, '0')}`);
</script>

<section class="day">
  <p class="narration">{ui.narration}</p>
  <div class="middle">
    {#if screen.kind === 'deaths'}
      <h2>{screen.title}</h2>
      {#each screen.deaths as d (d.name)}
        <div class="death">
          <BigText text={d.name} max={screen.deaths.length > 1 ? 0.2 : 0.3} />
          <p class="role">{d.emoji} war {d.role}{d.lover ? ' · 💘 verliebt' : ''}</p>
        </div>
      {/each}
    {:else if screen.kind === 'dayPick'}
      <h2>{screen.title}</h2>
      <p class="muted">{screen.prompt}</p>
      <div class="grid">
        {#each screen.candidates as c (c.id)}
          <button class="pick" class:on={picked === c.id} aria-pressed={picked === c.id} data-pick onclick={() => (picked = c.id)}>{c.label}</button>
        {/each}
      </div>
    {:else if screen.kind === 'day'}
      {#if screen.minutes > 0}
        <BigText text={clock} max={0.42} tone={left <= 30 && running ? 'accent' : 'ink'} />
      {/if}
      <p class="status">
        {#each screen.alive as c (c.id)}<span>{c.label}</span>{/each}
        {#each screen.dead as c (c.id)}<span class="dead">{c.label}</span>{/each}
      </p>
    {:else if screen.kind === 'message'}
      <BigText text={screen.title} max={0.16} />
    {:else if screen.kind === 'end'}
      <BigText text={screen.title} max={0.16} tone="accent" />
      <ul class="rows">
        {#each screen.rows as r (r.name)}
          <li class:gone={!r.alive}>{r.emoji} <b>{r.name}</b> – {r.role}{r.lover ? ' 💘' : ''} <span class="muted">· {r.word}</span></li>
        {/each}
      </ul>
    {/if}
  </div>
  <div class="actions">
    {#if screen.kind === 'dayPick'}
      {@const s = screen}
      <button class="btn" data-ok disabled={picked === null} onclick={() => s.done(picked)}>{s.button}</button>
      {#if s.allowNone}<button class="btn ghost" data-none onclick={() => s.done(null)}>{s.allowNone}</button>{/if}
    {:else if screen.kind === 'day'}
      {@const s = screen}
      {#if s.minutes > 0 && !running && left > 0}<button class="btn ghost" data-timer onclick={() => (running = true)}>Timer starten</button>{/if}
      <button class="btn" data-vote onclick={() => { running = false; s.done(); }}>Zur Abstimmung</button>
    {:else}
      {@const s = screen}
      <button class="btn" data-next onclick={() => s.done()}>{screen.kind === 'end' ? 'Nochmal spielen' : screen.button}</button>
    {/if}
  </div>
</section>

<style>
  .day { min-height: 100dvh; display: grid; grid-template-rows: auto 1fr auto; gap: 2vmin; padding: 3vmin var(--edge); }
  .narration { margin: 0; }
  .middle { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1.5vmin; }
  h2 { margin: 0; font-family: var(--serif); font-weight: 400; font-size: clamp(22px, 6vmin, 40px); }
  .death { width: 100%; text-align: center; }
  .role { margin: 0; font-size: clamp(18px, 5vmin, 32px); color: var(--muted); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; width: 100%; }
  .pick { min-height: 56px; border-radius: 12px; border: 2px solid var(--line); background: var(--surface); font-size: 20px; font-weight: 700; cursor: pointer; }
  .pick.on { border-color: var(--accent); background: var(--accent); color: var(--accent-ink); }
  .status { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; margin: 0; }
  .status span { padding: 2px 10px; border: 1px solid var(--line); border-radius: 999px; }
  .status .dead { text-decoration: line-through; opacity: .5; }
  .rows { list-style: none; padding: 0; margin: 0; columns: 2; font-size: 17px; }
  .rows li { break-inside: avoid; padding: 2px 0; }
  .rows .gone { opacity: .55; }
  .actions { display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; }
</style>
