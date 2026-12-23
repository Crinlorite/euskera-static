<script lang="ts">
  import { inlineMd } from '../../lib/inline-md';
  import { createEventDispatcher } from 'svelte';
  import { t, tf } from '../../i18n/ui';
  import { playEu } from '../../lib/audio';
  import type { LocaleCode } from '../../i18n/config';

  export let id: string;
  export let pairs: Array<{ eu: string; es: string }>;
  export let locale: LocaleCode = 'es';
  // Mejor nota de una visita anterior (null = nunca resuelto).
  export let restoredScore: number | null = null;

  type Side = 'left' | 'right';
  interface Item { side: Side; text: string; pairIndex: number; matched: boolean; }

  function shuffle<T>(arr: T[]): T[] {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  let left: Item[] = shuffle(pairs.map((p, i) => ({ side: 'left' as Side, text: p.eu, pairIndex: i, matched: false })));
  let right: Item[] = shuffle(pairs.map((p, i) => ({ side: 'right' as Side, text: p.es, pairIndex: i, matched: false })));
  let selected: Item | null = null;
  let mistakes = 0;
  let done = false;

  const dispatch = createEventDispatcher<{ result: { exerciseId: string; score: number; finished: boolean } }>();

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
      playEu(pairs[item.pairIndex].eu);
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
    }
  }
</script>

<div class="ex">
  {#if restoredScore !== null}
  <div class="solved" role="status">
    <span class="ok">✓ {t(locale, 'exercise.done')} · {restoredScore}%</span>
    <button class="btn btn-secondary" on:click={() => (restoredScore = null)}>{t(locale, 'exercise.redo')}</button>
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
            disabled={item.matched}
            on:click={() => pick(item)}
          >{item.text}</button>
        </li>
      {/each}
    </ul>
    <ul>
      {#each right as item}
        <li>
          <button
            class:selected={selected === item}
            class:matched={item.matched}
            disabled={item.matched}
            on:click={() => pick(item)}
          >{@html inlineMd(item.text)}</button>
        </li>
      {/each}
    </ul>
  </div>
  <p class="hint" role="status">
    {#if done}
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
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-3); }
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
  }
  button:hover:not([disabled]) { border-color: var(--c-text-dim); }
  button.selected { background: var(--c-red-soft); border-color: var(--c-red); }
  button.matched { background: var(--c-green-soft); border-color: var(--c-green); color: var(--c-green-strong); }
  .hint { color: var(--c-text-muted); margin-block: var(--s-3) 0; font-size: 0.9rem; }
  .hint .ok { color: var(--c-green-strong); font-weight: 600; }
  .solved { display: flex; align-items: center; justify-content: space-between; gap: var(--s-3); flex-wrap: wrap; }
  .solved .ok { color: var(--c-green-strong); font-weight: 600; }
</style>
