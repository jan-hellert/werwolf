<script lang="ts">
  /* Silent result cards for a woken role: a player, a role or a team. Big enough to read from afar. */
  import { getRole } from '../engine/registry';
  import type { Card, Player } from '../engine/types';
  import BigText from './BigText.svelte';

  let { card, players }: { card: Card; players: readonly Player[] } = $props();

  const name = (id: number) => players[id]?.name ?? '?';
</script>

<div class="card">
  {#if card.kind === 'text'}
    <BigText text={card.text} max={0.12} />
  {:else if card.kind === 'player'}
    <p class="label">{card.label}</p>
    <BigText text={name(card.player)} tone="accent" />
  {:else if card.kind === 'role'}
    {@const r = getRole(card.role)}
    <p class="label">{name(card.player)} ist …</p>
    <span class="emoji">{r.emoji}</span>
    <BigText text={r.name} max={0.3} tone={r.team === 'wolf' ? 'evil' : 'good'} />
  {:else if card.kind === 'team'}
    <p class="label">{name(card.player)} ist …</p>
    <span class="emoji">{card.team === 'wolf' ? '🐺' : '🧑‍🌾'}</span>
    <BigText text={card.team === 'wolf' ? 'böse' : 'gut'} max={0.34} tone={card.team === 'wolf' ? 'evil' : 'good'} />
  {/if}
</div>

<style>
  .card { display: flex; flex-direction: column; align-items: center; gap: 1vmin; width: 100%; }
  .label { margin: 0; font-size: clamp(18px, 5vmin, 34px); color: var(--muted); }
  /* emoji above the word: BigText needs the full width to measure against */
  .emoji { font-size: 15vmin; line-height: 1; }
</style>
