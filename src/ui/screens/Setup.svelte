<script lang="ts">
  /* Setup: players, roles with their options (generated from each role's OptionSchema), narrator
     style, discussion time, camera and sound. Operator-only screen, read up close. */
  import { onMount } from 'svelte';
  import { ui } from '../../app/screen.svelte';
  import { saveSettings, settings } from '../../app/settings.svelte';
  import { loadModel } from '../../camera/camera.svelte';
  import { FILLER_ROLE, validateSetup } from '../../engine/game';
  import { allRoles } from '../../engine/registry';
  import type { OptionSpec, Style } from '../../engine/types';

  let { start }: { start: () => void } = $props();

  // fetch the gesture model early; it takes a few seconds on a phone
  onMount(() => { loadModel().catch(() => {}); });

  const STYLE_LABELS: Record<Style, string> = { grusel: 'Gruselig', maerchen: 'Märchenonkel', kinder: 'Für Kinder' };
  const roles = allRoles().filter(r => r.id !== FILLER_ROLE);

  let newName = $state('');
  let error = $state('');

  const fillers = $derived(settings.names.length - Object.values(settings.roles).reduce((s, c) => s + c, 0));

  function addName() {
    const v = newName.trim();
    if (!v) return;
    if (settings.names.some(n => n.toLowerCase() === v.toLowerCase())) {
      error = `„${v}“ ist schon eingetragen.`;

      return;
    }
    settings.names.push(v);
    newName = '';
    error = '';
    saveSettings();
  }

  function setCount(id: string, n: number) {
    const max = roles.find(r => r.id === id)?.max ?? 1;
    settings.roles[id] = Math.max(0, Math.min(max, n));
    saveSettings();
  }

  function optionValue(roleId: string, key: string, spec: OptionSpec): unknown {
    return settings.options[roleId]?.[key] ?? spec.default;
  }

  function setOption(roleId: string, key: string, value: unknown) {
    settings.options[roleId] = { ...(settings.options[roleId] ?? {}), [key]: value };
    saveSettings();
  }

  function tryStart() {
    const setup = { roles: Object.fromEntries(Object.entries(settings.roles).filter(([, c]) => c > 0)), options: settings.options };
    const problem = validateSetup(settings.names, setup);
    if (problem) {
      error = problem;

      return;
    }
    error = '';
    start();
  }
</script>

<section class="setup">
  <h1>Werwolf</h1>
  <p class="narration">Ich bin heute euer Erzähler. Nachts wählt ihr per Handzeichen – niemand muss das Handy berühren.</p>

  <h2>Mitspieler</h2>
  <p class="muted small">In Sitzreihenfolge eintragen.</p>
  <form class="row" onsubmit={e => { e.preventDefault(); addName(); }}>
    <input type="text" bind:value={newName} placeholder="Name eingeben" maxlength="20" autocomplete="off" aria-label="Name" />
    <button class="btn" type="submit">Hinzufügen</button>
  </form>
  <ol class="names">
    {#each settings.names as n, i (n)}
      <li>{n}<button class="x" aria-label="{n} entfernen" onclick={() => { settings.names.splice(i, 1); saveSettings(); }}>×</button></li>
    {:else}
      <li class="muted">Noch niemand – mindestens 5 Spieler.</li>
    {/each}
  </ol>

  <h2>Rollen</h2>
  {#each roles as r (r.id)}
    {@const count = settings.roles[r.id] ?? 0}
    <div class="role">
      <div class="head">
        <span class="emoji">{r.emoji}</span>
        <span class="name">{r.name}</span>
        {#if (r.max ?? 1) > 1}
          <span class="stepper">
            <button aria-label="weniger {r.name}" onclick={() => setCount(r.id, count - 1)}>−</button>
            <b>{count}</b>
            <button aria-label="mehr {r.name}" onclick={() => setCount(r.id, count + 1)}>+</button>
          </span>
        {:else}
          <button class="switch" role="switch" aria-checked={count > 0} aria-label={r.name} onclick={() => setCount(r.id, count > 0 ? 0 : 1)}></button>
        {/if}
      </div>
      {#if count > 0 && Object.keys(r.options).length}
        <div class="options">
          {#each Object.entries(r.options) as [key, spec] (key)}
            {@const s = spec as OptionSpec}
            {#if s.kind === 'bool'}
              <label class="opt">
                <span>{s.label}{#if s.hint}<small>{s.hint}</small>{/if}</span>
                <button class="switch" role="switch" aria-checked={optionValue(r.id, key, s) === true} aria-label="{r.name}: {s.label}"
                  onclick={() => setOption(r.id, key, !(optionValue(r.id, key, s) === true))}></button>
              </label>
            {:else}
              <div class="opt">
                <span>{s.label}</span>
                <div class="seg">
                  {#each s.choices as c (c.value)}
                    <button class:on={optionValue(r.id, key, s) === c.value} onclick={() => setOption(r.id, key, c.value)}>{c.label}</button>
                  {/each}
                </div>
              </div>
            {/if}
          {/each}
        </div>
      {/if}
    </div>
  {/each}
  <div class="role"><div class="head"><span class="emoji">🧑‍🌾</span><span class="name">Dorfbewohner <small>füllen auf</small></span><b>{Math.max(0, fillers)}</b></div></div>

  <h2>Erzähler</h2>
  <div class="seg wide">
    {#each Object.entries(STYLE_LABELS) as [k, label] (k)}
      <button class:on={settings.style === k} onclick={() => { settings.style = k as Style; saveSettings(); }}>{label}</button>
    {/each}
  </div>
  <div class="opt">
    <span>Diskussionszeit am Tag<small>Minuten, 0 = ohne Timer</small></span>
    <span class="stepper">
      <button aria-label="weniger Minuten" onclick={() => { settings.discussionMin = Math.max(0, settings.discussionMin - 1); saveSettings(); }}>−</button>
      <b>{settings.discussionMin}</b>
      <button aria-label="mehr Minuten" onclick={() => { settings.discussionMin = Math.min(15, settings.discussionMin + 1); saveSettings(); }}>+</button>
    </span>
  </div>

  <details>
    <summary>Kamera, Gesten &amp; Klang</summary>
    <button class="btn ghost" onclick={() => (ui.screen = { kind: 'gestureTest' })}>Gesten testen</button>
    <label class="slider">Name wechselt alle <b>{(settings.scanMs / 1000).toFixed(2).replace('.', ',')} s</b>
      <input type="range" min="1000" max="4000" step="250" bind:value={settings.scanMs} onchange={saveSettings} /></label>
    <label class="slider">Geste halten <b>{(settings.holdMs / 1000).toFixed(1).replace('.', ',')} s</b>
      <input type="range" min="300" max="2000" step="100" bind:value={settings.holdMs} onchange={saveSettings} /></label>
    <label class="slider">Mindest-Sicherheit <b>{Math.round(settings.minScore * 100)} %</b>
      <input type="range" min="0.3" max="0.95" step="0.05" bind:value={settings.minScore} onchange={saveSettings} /></label>
    <label class="opt"><span>Mondlicht<small>Heller Bildschirm beim Wählen beleuchtet die Hände</small></span>
      <button class="switch" role="switch" aria-checked={settings.moonlight} aria-label="Mondlicht" onclick={() => { settings.moonlight = !settings.moonlight; saveSettings(); }}></button></label>
    <label class="opt"><span>Geräusche<small>Wind, Grillen, Eule, Wolfsheulen – überdecken nachts auch Rascheln</small></span>
      <button class="switch" role="switch" aria-checked={settings.sound} aria-label="Geräusche" onclick={() => { settings.sound = !settings.sound; saveSettings(); }}></button></label>
    <label class="slider">Lautstärke Geräusche <b>{Math.round(settings.volume * 100)} %</b>
      <input type="range" min="0" max="1" step="0.05" bind:value={settings.volume} onchange={saveSettings} /></label>
  </details>

  {#if error}<p class="error" role="alert">{error}</p>{/if}
  <button class="btn wide" data-start onclick={tryStart}>Rollen verteilen</button>
  <p class="muted small center"><a href="./legacy/">Alte Version</a></p>
</section>

<style>
  .setup { max-width: 640px; margin: 0 auto; padding: 16px var(--edge) 40px; }
  h1 { font-family: var(--serif); font-weight: 400; font-size: 40px; text-align: center; margin: 8px 0 4px; }
  h2 { font-family: var(--serif); font-weight: 400; font-size: 26px; margin: 26px 0 8px; }
  .small { font-size: 15px; margin: 0 0 8px; }
  .center { text-align: center; }
  .center a { color: var(--muted); }
  .row { display: flex; gap: 8px; }
  input[type=text] { flex: 1; padding: 12px 14px; border-radius: 12px; border: 2px solid var(--line); background: var(--surface); color: var(--ink); font: inherit; }
  .names { padding: 0 0 0 1.6em; margin: 10px 0 0; }
  .names li { padding: 6px 0; border-bottom: 1px solid var(--line); }
  .names .x { float: right; background: none; border: none; color: var(--muted); font-size: 22px; cursor: pointer; padding: 0 8px; }
  .role { border-bottom: 1px solid var(--line); padding: 10px 0; }
  .head { display: flex; align-items: center; gap: 10px; }
  .emoji { font-size: 26px; }
  .name { flex: 1; font-weight: 700; }
  .name small, .opt small { display: block; font-weight: 400; color: var(--muted); font-size: 14px; }
  .options { margin: 8px 0 0 36px; display: flex; flex-direction: column; gap: 8px; }
  .opt { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 6px 0; }
  .stepper { display: inline-flex; align-items: center; gap: 12px; }
  .stepper button { width: 40px; height: 40px; border-radius: 50%; border: 2px solid var(--line); background: var(--surface); font-size: 22px; cursor: pointer; }
  .switch { width: 56px; height: 32px; border-radius: 999px; border: 2px solid var(--line); background: var(--surface); position: relative; cursor: pointer; flex: none; }
  .switch::after { content: ''; position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: var(--muted); transition: left .2s; }
  .switch[aria-checked='true'] { background: var(--accent); border-color: var(--accent); }
  .switch[aria-checked='true']::after { left: 27px; background: var(--accent-ink); }
  .seg { display: inline-flex; border: 2px solid var(--line); border-radius: 12px; overflow: hidden; }
  .seg.wide { display: flex; }
  .seg button { flex: 1; padding: 10px 12px; border: none; background: transparent; cursor: pointer; }
  .seg button.on { background: var(--accent); color: var(--accent-ink); font-weight: 700; }
  details { margin-top: 20px; border-top: 1px solid var(--line); padding-top: 8px; }
  summary { cursor: pointer; padding: 8px 0; font-weight: 700; }
  .slider { display: block; margin: 10px 0; color: var(--muted); }
  .slider b { color: var(--ink); }
  .slider input { width: 100%; }
  .error { color: var(--evil); text-align: center; font-weight: 700; }
  .btn.wide { margin-top: 20px; }
</style>
