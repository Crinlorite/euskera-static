<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import { t } from '../../i18n/ui';
  import { inlineMd } from '../../lib/inline-md';
  import { ordenOpciones } from '../../lib/opciones';
  import { esRtl, type LocaleCode } from '../../i18n/config';

  export let id: string;
  export let prompt: string;
  export let options: string[];
  export let answer: number;
  export let explanation: string | undefined = undefined;
  export let locale: LocaleCode = 'es';
  $: rtl = esRtl(locale);
  // Mejor nota de una visita anterior (null = nunca resuelto). Se muestra un
  // resumen "Resuelto" en vez del ejercicio; "Repetir" lo reabre limpio.
  export let restoredScore: number | null = null;

  let chosen: number | null = null;
  /** Cuántas veces se ha hecho ya, y sitio de la correcta la primera vez (`sitiosCorrecta`). */
  export let vez = 0;
  export let sitio = -1;
  $: orden = ordenOpciones(id, options.length, vez, answer, sitio);

  function repetir() {
    vez += 1;
    restoredScore = null;
  }
  const dispatch = createEventDispatcher<{ result: { exerciseId: string; score: number; finished: boolean } }>();

  function pick(i: number) {
    if (chosen !== null) return;
    chosen = i;
    const correct = i === answer;
    dispatch('result', { exerciseId: id, score: correct ? 100 : 0, finished: true });
  }
</script>

<div class="ex">
  {#if restoredScore !== null}
  <p class="prompt">{@html inlineMd(prompt, rtl)}</p>
  <div class="solved" role="status">
    <span class="ok">✓ {t(locale, 'exercise.done')} · {restoredScore}%</span>
    <button class="btn btn-secondary" on:click={repetir}>{t(locale, 'exercise.redo')}</button>
  </div>
  {:else}
  <p class="prompt">{@html inlineMd(prompt, rtl)}</p>
  <ul>
    {#each orden as i (i)}
      <li>
        <button
          class="opt"
          class:correct={chosen !== null && i === answer}
          class:wrong={chosen === i && i !== answer}
          disabled={chosen !== null}
          on:click={() => pick(i)}
        >
          <span class="dot"></span><span>{@html inlineMd(options[i], rtl)}</span>
        </button>
      </li>
    {/each}
  </ul>
  <p class="feedback" role="status">
    {#if chosen !== null && chosen === answer}
      <span class="ok">{t(locale, 'exercise.correct')}</span>
    {:else if chosen !== null}
      {t(locale, 'exercise.was')} <strong>{@html inlineMd(options[answer], rtl)}</strong>
    {/if}
  </p>
  {#if chosen !== null && explanation}
    <p class="explain">{@html inlineMd(explanation, rtl)}</p>
  {/if}
  {/if}
</div>

<style>
  .ex { padding: var(--s-5); border: 1px solid var(--c-border); border-radius: var(--r-lg); margin-block: var(--s-4); }
  .prompt { font-weight: 600; margin: 0 0 var(--s-3); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--s-2); }
  .opt {
    overflow-wrap: anywhere;
    inline-size: 100%;
    text-align: start;
    padding: var(--s-3);
    border: 1px solid var(--c-border);
    border-radius: var(--r-md);
    background: var(--c-bg);
    transition: background-color 200ms, border-color 200ms, transform 200ms;
    display: flex; align-items: center; gap: var(--s-3);
  }
  .opt:hover:not([disabled]) { border-color: var(--c-text-dim); }
  .opt[disabled] { cursor: default; }
  .opt[disabled]:not(.correct) { opacity: 0.85; }
  .dot { inline-size: 1rem; block-size: 1rem; border-radius: 50%; border: 2px solid var(--c-control); flex-shrink: 0; }
  .correct { background: var(--c-green-soft); border-color: var(--c-green); animation: bounce 200ms; }
  .correct .dot { border-color: var(--c-green); background: var(--c-green); }
  .wrong { background: var(--c-red-soft); border-color: var(--c-red); }
  .feedback { color: var(--c-green-strong); margin-block: var(--s-3) 0; }
  .feedback .ok { font-weight: 600; }
  .explain { color: var(--c-text-muted); margin-block-start: var(--s-2); font-size: 0.9rem; }
  .solved { display: flex; align-items: center; justify-content: space-between; gap: var(--s-3); flex-wrap: wrap; }
  .solved .ok { color: var(--c-green-strong); font-weight: 600; }
  @keyframes bounce {
    0% { transform: scale(1); } 50% { transform: scale(1.03); } 100% { transform: scale(1); }
  }
  @media (prefers-reduced-motion: reduce) {
    .correct { animation: none; }
  }
</style>
