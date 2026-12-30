<script lang="ts">
  import { createEventDispatcher, onDestroy } from 'svelte';
  import { t, tf } from '../../i18n/ui';
  import { speak, canSpeak } from '../../lib/platform';
  import { inlineMd } from '../../lib/inline-md';
  import { hasEuAudio, playEu, stopEu } from '../../lib/audio';
  import { esRtl, type LocaleCode } from '../../i18n/config';

  export let id: string;
  export let cards: Array<{ eu: string; es: string }>;
  export let locale: LocaleCode = 'es';
  $: rtl = esRtl(locale);
  // Mejor nota de una ronda anterior (null = nunca completada).
  export let restoredScore: number | null = null;

  function shuffle<T>(arr: T[]): T[] {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  let deck = shuffle(cards);
  let i = 0;
  let flipped = false;
  let known = 0;
  let lastRound: { known: number; total: number } | null = null;

  const dispatch = createEventDispatcher<{ result: { exerciseId: string; score: number; finished: boolean } }>();

  function flip() { flipped = !flipped; }
  // Un botón dentro de otro es HTML inválido y el lector de pantalla no llega al
  // de dentro. La tarjeta es un marco con dos botones hermanos: el de girar, que
  // se estira (::after) hasta ocuparla entera, y el del altavoz, por encima.
  // Al dejar la tarjeta (o el ejercicio) no puede sonar luego la de antes.
  onDestroy(stopEu);
  function mark(knew: boolean) {
    stopEu();
    if (knew) known += 1;
    flipped = false;
    if (i < deck.length - 1) {
      i += 1;
    } else {
      const score = Math.round((known / deck.length) * 100);
      dispatch('result', { exerciseId: id, score, finished: true });
      lastRound = { known, total: deck.length };
      deck = shuffle(cards);
      i = 0;
      known = 0;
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
  <!-- Se lee entera al cambiar de tarjeta o darle la vuelta: el foco sigue en el botón pulsado. -->
  <p class="meta" role="status" aria-atomic="true">
    {tf(locale, 'exercise.flash.counter', i + 1, deck.length)}<span class="sr-only">:
      {#if flipped}{@html inlineMd(deck[i].es, rtl)}{:else}<bdi dir="ltr" lang="eu">{deck[i].eu}</bdi>{/if}</span>
  </p>
  <div class="card">
    <button class="flip" type="button" aria-describedby={`${id}-pista`} on:click={flip}>
      {#if !flipped}<span class="front"><bdi dir="ltr" lang="eu">{deck[i].eu}</bdi></span>{:else}<span class="back">{@html inlineMd(deck[i].es, rtl)}</span>{/if}
    </button>
    {#if !flipped}
      {#if hasEuAudio(deck[i].eu) || canSpeak()}<button class="tts-btn" type="button" aria-label="Entzun" on:click={() => { const eu = deck[i].eu; if (!playEu(eu, () => speak(eu))) speak(eu); }}>🔊</button>{/if}
    {/if}
    <small id={`${id}-pista`}>{t(locale, flipped ? 'exercise.flash.hide' : 'exercise.flash.reveal')}</small>
  </div>
  <div class="actions">
    <button class="btn btn-secondary" on:click={() => mark(false)}>{t(locale, 'exercise.flash.learning')}</button>
    <button class="btn btn-primary" on:click={() => mark(true)}>{t(locale, 'exercise.flash.known')}</button>
  </div>
  <p class="round" role="status">
    {#if lastRound}
      {tf(locale, 'exercise.flash.round', lastRound.known, lastRound.total)}
    {/if}
  </p>
  {/if}
</div>

<style>
  .ex { padding: var(--s-5); border: 1px solid var(--c-border); border-radius: var(--r-lg); margin-block: var(--s-4); }
  .meta { color: var(--c-text-muted); font-size: 0.875rem; margin: 0 0 var(--s-3); text-align: center; }
  .card {
    inline-size: 100%;
    min-block-size: 180px;
    border: 1px solid var(--c-border);
    border-radius: var(--r-lg);
    background: var(--c-bg-alt);
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    place-items: center;
    gap: var(--s-2);
    padding: min(var(--s-6), 6vw);
    transition: transform 200ms;
    text-align: center;
    position: relative;
  }
  .flip { max-inline-size: 100%; text-align: center; overflow-wrap: anywhere; }
  .flip::after { content: ''; position: absolute; inset: 0; border-radius: var(--r-lg); }
  .flip:focus-visible { outline: none; }
  .flip:focus-visible::after { outline: 2px solid var(--c-red); outline-offset: 2px; }
  .card:hover { transform: translateY(-1px); }
  .front, .back { font-size: 1.6rem; font-weight: 700; }
  .back { font-style: italic; color: var(--c-text-muted); font-weight: 500; }
  small { color: var(--c-text-muted); font-size: 0.8rem; }
  .tts-btn {
    border: 1px solid var(--c-border);
    border-radius: var(--r-md);
    background: var(--c-bg);
    cursor: pointer;
    min-inline-size: 48px;
    min-block-size: 48px;
    font-size: 1.1rem;
    line-height: 1;
    position: relative;
    z-index: 1;
  }
  .tts-btn:hover { background: var(--c-bg-alt); }
  .actions { display: flex; flex-wrap: wrap; gap: var(--s-3); margin-block-start: var(--s-4); justify-content: center; }
  .round { color: var(--c-green-strong); text-align: center; font-size: 0.9rem; margin-block: var(--s-3) 0; }
  .solved { display: flex; align-items: center; justify-content: space-between; gap: var(--s-3); flex-wrap: wrap; }
  .solved .ok { color: var(--c-green-strong); font-weight: 600; }
</style>
