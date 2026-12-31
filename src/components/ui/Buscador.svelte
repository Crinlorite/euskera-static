<script lang="ts">
  import { busca, prepara, type Datos, type Hallazgos, type Indice } from '../../lib/buscador';

  /** Dirección del índice; se pide una vez, al empezar a usar la caja. */
  export let fuente: string;
  export let locale: string = 'es';

  let texto = '';
  let indice: Indice | null = null;
  let lecciones: Datos['lecciones'] = [];
  let falla = false;
  let cargando: Promise<void> | null = null;

  function carga() {
    cargando ??= fetch(fuente).then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d: Datos) => { lecciones = d.lecciones; indice = prepara(d.fichas); falla = false; })
      .catch(() => { falla = true; cargando = null; });
  }

  let r: Hallazgos | null = null;
  $: r = indice && texto.trim().length > 1 ? busca(texto, indice) : null;
  $: grupos = r ? [
    { t: '', f: r.exactas },
    { t: 'Quizá sea…', f: r.quizas },
    { t: 'En euskera se dice', f: r.castellano },
    { t: 'Aparece en estas frases', f: r.dentro },
  ].filter((g) => g.f.length) : [];
</script>

<div class="buscador" role="search">
  <label for="hiz-busca">Busca una palabra o una frase, aunque la escribas como te suena</label>
  <input id="hiz-busca" type="search" bind:value={texto} on:focus={carga} on:input={carga}
    placeholder="ser modus" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="80" />
  <div class="res" aria-live="polite">
    {#if falla}
      <p class="nada">No se ha podido cargar el buscador. Comprueba la conexión e inténtalo de nuevo.</p>
    {:else if r && !grupos.length}
      <p class="nada">No lo encuentro en las lecciones de A1 y A2.</p>
    {/if}
    {#each grupos as g (g.t)}
      {#if g.t}<p class="grupo">{g.t}</p>{/if}
      <ul>
        {#each g.f as [eu, acepciones] (eu)}
          <li>
            <span class="eu"><bdi lang="eu">{eu}</bdi></span>
            {#each acepciones.slice(0, 4) as [es, n] (es)}
              <span class="ac"><span class="es">{es || 'Tema de la lección'}</span> <a href={`/${locale}/${lecciones[n][0]}/`}>{lecciones[n][1]}</a></span>
            {/each}
          </li>
        {/each}
      </ul>
    {/each}
  </div>
</div>

<style>
  .buscador { margin-block: var(--s-5); max-inline-size: 640px; }
  label { display: block; font-weight: 600; margin-block-end: var(--s-2); }
  input { inline-size: 100%; min-block-size: 52px; padding: 0 var(--s-4); font: inherit; font-size: 1.1rem;
    border: 1px solid var(--c-text-muted); border-radius: var(--r-lg); background: var(--c-bg); color: inherit; }
  input:focus-visible { outline: 3px solid var(--c-red); outline-offset: 2px; }
  .grupo { margin: var(--s-4) 0 var(--s-2); font-weight: 700; }
  .nada { margin: var(--s-3) 0 0; color: var(--c-text-muted); }
  ul { list-style: none; margin: var(--s-3) 0 0; padding: 0; display: grid; gap: var(--s-2); }
  li { display: grid; gap: 2px; padding: var(--s-3) var(--s-4); border: 1px solid var(--c-border); border-radius: var(--r-lg); background: var(--c-bg); }
  .eu { font-weight: 700; font-size: 1.1rem; }
  .ac { display: flex; flex-wrap: wrap; align-items: center; column-gap: var(--s-3); }
  li a { font-size: 0.9rem; min-block-size: 32px; display: inline-flex; align-items: center; }
</style>
