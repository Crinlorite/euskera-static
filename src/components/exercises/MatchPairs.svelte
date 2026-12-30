<script lang="ts">
  import { inlineMd } from '../../lib/inline-md';
  import { ordenOpciones } from '../../lib/opciones';
  import { createEventDispatcher } from 'svelte';
  import { t, tf } from '../../i18n/ui';
  import { playEu } from '../../lib/audio';
  import { esRtl, type LocaleCode } from '../../i18n/config';

  export let id: string;
  export let pairs: Array<{ eu: string; es: string }>;
  export let locale: LocaleCode = 'es';
  $: rtl = esRtl(locale);
  // Mejor nota de una visita anterior (null = nunca resuelto).
  export let restoredScore: number | null = null;

  type Side = 'left' | 'right';
  interface Item { side: Side; text: string; pairIndex: number; matched: boolean; }

  // ⛔ Nada de Math.random() aquí: el servidor y el navegador tienen que barajar
  // igual. Svelte no corrige un {@html} al hidratar, así que con dos órdenes
  // distintos se veían los textos de uno y se corregía con las parejas del otro.
  const baraja = (side: Side, vez: number): Item[] =>
    ordenOpciones(`${id}-${side}`, pairs.length, vez).map((i) => ({
      side, text: side === 'left' ? pairs[i].eu : pairs[i].es, pairIndex: i, matched: false,
    }));

  /** Cuántas veces se ha hecho ya: cada una sale en otro orden. */
  export let vez = 0;
  let left: Item[] = baraja('left', vez);
  let right: Item[] = baraja('right', vez);
  let selected: Item | null = null;
  let mistakes = 0;
  let done = false;

  let last: { eu: string; es: string } | null = null; // la última pareja acertada, para el lector de pantalla
  const dispatch = createEventDispatcher<{ result: { exerciseId: string; score: number; finished: boolean } }>();

  function repetir() {
    vez += 1;
    left = baraja('left', vez);
    right = baraja('right', vez);
    restoredScore = null;
  }
    last = null;

  function pick(item: Item) {
    if (item.matched) return;
    if (!selected) { selected = item; return; }
    if (selected.side === item.side) { selected = item; return; }
    if (selected.pairIndex === item.pairIndex) {
      selected.matched = true;
      item.matched = true;
      left = [...left];
      right = [...right];
      // refuerzo pasivo: al acertar, suena el lado euskera (si hay audio)
      last = pairs[item.pairIndex];
      playEu(last.eu);
      selected = null;
      const allMatched = left.every((l) => l.matched);
      if (allMatched) {
        done = true;
        const score = Math.max(0, 100 - mistakes * 10);
        dispatch('result', { exerciseId: id, score, finished: true });
      }
    } else {
      mistakes += 1;
      selected = null;
      last = null;
    }
  }
</script>

<div class="ex">
  {#if restoredScore !== null}
  <div class="solved" role="status">
    <span class="ok">✓ {t(locale, 'exercise.done')} · {restoredScore}%</span>
    <button class="btn btn-secondary" on:click={repetir}>{t(locale, 'exercise.redo')}</button>
  </div>
  {:else}
  <p class="meta">{t(locale, 'exercise.match.help')}</p>
  <div class="grid">
    <ul>
      {#each left as item}
        <li>
          <button
            class:selected={selected === item}
            class:matched={item.matched}
            aria-pressed={selected === item}
            aria-disabled={item.matched}
            on:click={() => pick(item)}
          ><bdi dir="ltr" lang="eu">{item.text}</bdi>{#if item.matched}<span class="ya" aria-hidden="true">✓</span>{/if}</button>
        </li>
      {/each}
    </ul>
    <ul>
      {#each right as item}
        <li>
          <button
            class:selected={selected === item}
            class:matched={item.matched}
            aria-pressed={selected === item}
            aria-disabled={item.matched}
            on:click={() => pick(item)}
          >{@html inlineMd(item.text, rtl)}{#if item.matched}<span class="ya" aria-hidden="true">✓</span>{/if}</button>
        </li>
      {/each}
    </ul>
  </div>
  <p class="hint" role="status">
    {#if done}
    {#if last}<span class="sr-only">✓ <bdi dir="ltr" lang="eu">{last.eu}</bdi> = {@html inlineMd(last.es, rtl)}.</span>{/if}
      <span class="ok">{t(locale, 'exercise.correct')}</span>
      {#if mistakes > 0}· {tf(locale, 'exercise.match.mistakes', mistakes)}{/if}
    {:else if mistakes > 0}
      {tf(locale, 'exercise.match.mistakes', mistakes)}
    {/if}
  </p>
  {/if}
</div>

<style>
  .ex { padding: var(--s-5); border: 1px solid var(--c-border); border-radius: var(--r-lg); margin-block: var(--s-4); }
  .meta { color: var(--c-text-muted); margin: 0 0 var(--s-3); }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--s-3); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--s-2); }
  button {
    inline-size: 100%;
    padding: var(--s-3);
    border: 1px solid var(--c-border);
    border-radius: var(--r-md);
    background: var(--c-bg);
    text-align: center;
    transition: background 150ms, border-color 150ms;
    min-block-size: 44px;
    overflow-wrap: anywhere;
  }
  @media (max-width: 420px) {
    .ex { padding: var(--s-4) var(--s-3); }
    button { padding: var(--s-2); }
  }
  button:hover:not([aria-disabled='true']) { border-color: var(--c-text-dim); }
  /* El contorno grueso y el ✓ dicen lo mismo que el color. */
  button.selected { background: var(--c-red-soft); border-color: var(--c-red-strong); box-shadow: 0 0 0 2px var(--c-red-strong); }
  button.matched { background: var(--c-green-soft); border-color: var(--c-green); color: var(--c-green-strong); cursor: default; }
  .ya { margin-inline-start: var(--s-2); font-weight: 700; }
  .hint { color: var(--c-text-muted); margin-block: var(--s-3) 0; font-size: 0.9rem; }
  .hint .ok { color: var(--c-green-strong); font-weight: 600; }
  .solved { display: flex; align-items: center; justify-content: space-between; gap: var(--s-3); flex-wrap: wrap; }
  .solved .ok { color: var(--c-green-strong); font-weight: 600; }
</style>
