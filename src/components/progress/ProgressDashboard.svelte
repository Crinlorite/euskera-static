<script lang="ts">
  import { onMount } from 'svelte';
  import { appStoreReviewUrl } from '../../lib/appstore';
  import {
    getProgress, exportHash, importHash, isStorageAvailable, unlockAchievements, setWeeklyGoal, hasUnsavedProgress, sendToNative, SAVED_EVENT, PROGRESS_EVENT,
    type ProgressV1,
  } from '../../stores/progress';
  import { t, tf, tp } from '../../i18n/ui';
  import { shareProgress, canRequestReview, canCloudSync, isCloudSyncEnabled, setCloudSync, nativePlatform } from '../../lib/platform';
  import { URL_VALORAR_ANDROID } from '../../lib/migrar.mjs';
  import { countStates } from '../../lib/lesson-state';
  import { readIndex, type LessonIndex } from '../../lib/lesson-index';
  import { countDue, countGraduated, nextDueDate } from '../../lib/review';
  import { formatDayLong, todayKey } from '../../lib/dates';
  import { nextLesson, type NextReason } from '../../lib/next-lesson';
  import { activeDaysThisMonth, activeDaysThisWeek, clampGoal, gridCells, studyDays } from '../../lib/activity';
  import { countVocab } from '../../lib/vocab';
  import ActivityGrid from './ActivityGrid.svelte';
  import { esRtl, type LocaleCode } from '../../i18n/config';
  import { inlineMd } from '../../lib/inline-md';

  export let locale: LocaleCode;
  /** Unidades de los niveles abiertos (sin lecciones): contexto y enlace de «Continuar». */
  export let units: Array<{ id: string; code: string; title: string; order: number; level: string }> = [];
  /** Solo en el idioma con diccionario completo: palabras con página propia por unidad, y su enlace. */
  export let hizByUnit: Record<string, number> = {};
  export let hizHref: string = '';

  let progress: ProgressV1 | null = null;
  // Lecciones de los niveles abiertos del idioma: el índice embebido en la página
  // (LessonIndexData). Solo cuentan las que existen aquí, con el mismo cálculo
  // que la barra lateral (antes se contaba cualquier clave guardada como «empezada»).
  let index: LessonIndex = {};
  $: counts = progress ? countStates(progress.lessons, index) : null;
  // Repaso: lo que toca hoy y lo que ya salió de la cola, con el mismo índice.
  $: dueToday = progress ? countDue(progress, index, { kind: 'all' }, todayKey()) : 0;
  $: graduated = progress ? countGraduated(progress, index) : 0;
  // Sin pendientes: cuándo vuelve a tocar (la misma fecha que enseña /repaso/).
  $: nextDue = progress ? nextDueDate(progress, index, { kind: 'all' }, todayKey()) : '';
  // Los textos compuestos van aquí y no en el marcado: Svelte recorta el espacio
  // con que empieza un bloque {#if} (« · …» quedaría pegado).
  $: reviewLine = dueToday
    ? tf(locale, 'lesson.toreview', dueToday)
    : t(locale, 'review.empty') + (nextDue ? ` · ${tf(locale, 'review.next', formatDayLong(locale, nextDue))}` : '');

  // «Continuar»: la siguiente lección (nextLesson) con su unidad. El orden del
  // currículo es el de inserción del índice (progreso.astro lo construye así).
  interface NextCard {
    reason: NextReason;
    title: string;
    href: string;
    level: string;
    unitOrder: string;
    unitTitle: string;
    unitDone: number;
    unitTotal: number;
    unitPerfect: number;
  }
  function computeNext(p: ProgressV1, idx: LessonIndex): NextCard | null {
    const order = Object.keys(idx);
    const r = nextLesson(p.lessons, idx, order);
    if (!r) return null;
    const e = idx[r.id];
    const u = units.find((x) => x.id === e?.u);
    if (!e || !u || !e.c) return null;
    const ofUnit = Object.fromEntries(order.filter((id) => idx[id].u === u.id).map((id) => [id, idx[id]]));
    const c = countStates(p.lessons, ofUnit);
    return {
      reason: r.reason,
      title: e.t ?? r.id,
      href: `/${locale}/${u.level}/${u.code}/${e.c}/`,
      level: u.level.toUpperCase(),
      unitOrder: String(u.order).padStart(2, '0'),
      unitTitle: u.title,
      unitDone: c.completed,
      unitTotal: c.total,
      unitPerfect: c.perfect,
    };
  }
  $: next = progress ? computeNext(progress, index) : null;
  // Nada empezado en los niveles abiertos: «Empezar por el A1» y nada que contar.
  $: empty = next?.reason === 'first';
  // La misma meta que la tarjeta de la unidad («Lecciones: 3/5 · Todo bien: 2»).
  $: nextMeta = next && !empty
    ? `${t(locale, 'unit.eyebrow')}: ${next.unitDone}/${next.unitTotal}${next.unitPerfect ? ` · ${t(locale, 'lesson.state.perfect')}: ${next.unitPerfect}` : ''}`
    : '';
  // Actividad (fase 3): días de `activity` más los deducidos de lo guardado antes
  // (solo al mostrar; nunca se escriben). La meta se acota al LEER: un código
  // importado puede traer 0 o 99.
  // Se recalcula en cada repintado: una pestaña que pasa la medianoche abierta
  // (la app en segundo plano) no debe seguir contando con el día de ayer.
  let today = todayKey();
  $: days = progress ? studyDays(progress) : new Map<string, number | null>();
  $: activeMonth = activeDaysThisMonth(days, today);
  $: activeWeek = activeDaysThisWeek(days, today);
  $: goal = progress ? clampGoal(progress.preferences.weeklyGoalDays) : 3;
  $: cells = gridCells(days, today);
  $: completedIds = progress ? Object.keys(index).filter((id) => progress?.lessons[id]?.status === 'completed') : [];
  $: words = countVocab(index, completedIds);
  // Diccionario: palabras con página de las unidades con alguna lección completada.
  $: hizCount = hizHref ? [...new Set(completedIds.map((id) => index[id].u))].reduce((n, u) => n + (hizByUnit[u] ?? 0), 0) : 0;
  $: weekLine = tf(locale, 'progress.goal.week', activeWeek, goal);
  $: gridLabel = `${t(locale, 'progress.activity')}: ${activeMonth} ${tp(locale, 'progress.days.active', activeMonth)} · ${weekLine}`;
  function onGoal(e: Event) {
    // El guardado avisa con PROGRESS_EVENT y `refresh` repinta con la meta nueva.
    setWeeklyGoal(Number((e.currentTarget as HTMLSelectElement).value));
  }

  let exportedHash = '';
  let importValue = '';
  let saveFailed = false;
  let banner = '';
  // Con el diálogo abierto, el resto de la página no se lee: sus avisos van dentro.
  let copied = false;
  let importError = false;
  let modalMode: 'none' | 'export' | 'import' = 'none';
  // Fila de valoración: solo si el binario nativo puede abrir su tienda
  // de verdad (misma versión que trae `requestReview`). Con el binario
  // viejo el enlace acabaría en una ficha web sin formulario → no se
  // muestra. En navegador tampoco. Se resuelve en cliente (onMount).
  let showRate = false;
  // Respaldo opcional en la nube DEL USUARIO. Apagado por defecto: el credo
  // promete que el progreso no sale del dispositivo, así que encenderlo es
  // una decisión suya y se puede revocar (al apagarlo el nativo borra la copia).
  let showSync = false;
  let syncOn = false;
  // Cada app valora en SU tienda. iOS: la del idioma del lector (sin país, Apple
  // manda a la de EE. UU.). Android: la ficha de Play, abierta por la tienda.
  let enAndroid = false;
  // Las apps no bajan ficheros: allí el código se copia o se comparte.
  let canDownload = true;
  $: RATE_URL = enAndroid ? URL_VALORAR_ANDROID : appStoreReviewUrl(locale);

  onMount(() => {
    showRate = canRequestReview();
    enAndroid = nativePlatform() === 'android';
    canDownload = !nativePlatform();
    showSync = canCloudSync();
    syncOn = isCloudSyncEnabled();
    if (!isStorageAvailable()) banner = t(locale, 'guest.banner');
    lookSaved();
    window.addEventListener(SAVED_EVENT, lookSaved);
    index = readIndex();
    refresh();
    // Importar un código o desbloquear un logro (cualquier guardado) repinta sin recargar.
    window.addEventListener(PROGRESS_EVENT, refresh);
    // Lo que guarda otra pestaña llega por `storage`: sin esto, la copia salía sin ello.
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(PROGRESS_EVENT, refresh);
      window.removeEventListener(SAVED_EVENT, lookSaved);
      window.removeEventListener('storage', refresh);
    };
  });

  // El guardado llega medio segundo después: puede fallar, o volver a caber, con la página abierta.
  function lookSaved() {
    const full = t(locale, 'guest.banner');
    if (hasUnsavedProgress()) banner = full;
    else if (banner === full && isStorageAvailable()) banner = '';
  }

  async function refresh() {
    today = todayKey();
    // iCloud puede haberla apagado desde otro dispositivo con esta página abierta.
    syncOn = isCloudSyncEnabled();
    const p = (progress = getProgress());
    exportedHash = ''; // hasta tener el código nuevo no se puede copiar el de antes
    const code = await exportHash(p);
    if (progress === p) exportedHash = code; // si entretanto hubo otro repintado, manda el suyo
  }

  function toggleSync() {
    syncOn = !syncOn;
    setCloudSync(syncOn);
    if (syncOn) void sendToNative();
  }

  // showModal() lleva el foco al diálogo, deja quieto lo de detrás y lo devuelve al
  // botón de antes al cerrar. Un WebView sin showModal lo enseña como hasta ahora.
  let modal: HTMLDialogElement | null = null;
  function asModal(node: HTMLDialogElement) {
    modal = node;
    if (typeof node.showModal === 'function') node.showModal();
    else node.setAttribute('open', '');
    return { destroy: () => { modal = null; } };
  }
  function closeModal() {
    if (modal?.open && typeof modal.close === 'function') modal.close();
    modalMode = 'none';
  }
  // Pulsar fuera: el clic del fondo llega al propio <dialog>, pero cae fuera de su caja.
  function clickOutside(e: MouseEvent) {
    if (e.target !== modal || !modal) return;
    const r = modal.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeModal();
  }
  function openImport() {
    saveFailed = false;
    importError = false;
    modalMode = 'import';
  }

  function openExport() {
    copied = false;
    void refresh(); // el código se calcula con lo último guardado, no con lo que había al entrar
    modalMode = 'export';
  }

  // El logro de exportar cambia el progreso y vacía `exportedHash` hasta recalcularlo:
  // cada acción se queda antes con el código que se ve.
  async function copyHash(code = exportedHash) {
    if (typeof navigator === 'undefined') return;
    await navigator.clipboard.writeText(code);
    copied = true;
    unlockAchievements(['first-export']);
  }

  function downloadHash() {
    const code = exportedHash;
    unlockAchievements(['first-export']);
    const blob = new Blob([code], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `euskera-progreso-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 40_000); // Safari puede tardar en leerlo
  }

  async function shareHash() {
    const code = exportedHash;
    const byApp = shareProgress(code);
    unlockAchievements(['first-export']);
    if (byApp) return;
    if (typeof navigator !== 'undefined' && (navigator as Navigator & { share?: (data: { title?: string; text?: string }) => Promise<void> }).share) {
      try {
        await (navigator as Navigator & { share: (data: { title?: string; text?: string }) => Promise<void> }).share({
          title: 'Mi progreso de euskera',
          text: code,
        });
      } catch {
        /* user cancelled */
      }
    } else {
      await copyHash(code);
    }
  }

  // Importar FUSIONA con lo que ya hay (solo puede añadir), así que no se pregunta
  // nada ni se descarta ninguna lección. Un código de una versión más nueva se
  // fusiona igual y solo se avisa.
  async function handleImport() {
    if (banner !== t(locale, 'guest.banner')) banner = ''; // el ✓ de una importación anterior no vale para esta
    const result = await importHash(importValue);
    saveFailed = result.reason === 'storage';
    importError = !result.ok && !saveFailed;
    if (!result.ok) {
      if (saveFailed) banner = t(locale, 'guest.banner');
      return;
    }
    banner = result.reason === 'outdated' ? t(locale, 'progress.import.outdated') : '✓';
    unlockAchievements(['first-import']);
    importValue = '';
    closeModal();
    await refresh();
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { importValue = String(reader.result ?? ''); };
    reader.readAsText(file);
  }
</script>

{#if banner}
  <div class="banner" role="status">{banner}</div>
{/if}

{#if next}
  <section class="next-card" aria-labelledby="next-title">
    <p class="next-ctx"><span class="eyebrow">{next.level} · {next.unitOrder}</span> <span class="next-unit">{@html inlineMd(next.unitTitle, esRtl(locale))}</span></p>
    <h2 id="next-title" class="next-title">{@html inlineMd(next.title, esRtl(locale))}</h2>
    {#if nextMeta}<p class="next-meta">{nextMeta}</p>{/if}
    <div class="next-actions">
      <a class="btn btn-primary" href={next.href}>{t(locale, empty ? 'home.cta.start' : 'common.continue')}</a>
      {#if empty}
        <button class="link-btn" type="button" on:click={openImport}>{t(locale, 'progress.import.title')}</button>
      {/if}
    </div>
  </section>
{/if}

{#if progress && counts && !empty}
  <section class="summary">
    <div class="card">
      <strong>{counts.completed}<small class="of">/{counts.total}</small></strong>
      <span>{tp(locale, 'progress.summary.completed', counts.completed)}</span>
    </div>
    <div class="card">
      <strong>{counts.perfect}</strong>
      <span>{t(locale, 'lesson.state.perfect')}</span>
    </div>
    <div class="card">
      <strong>{activeMonth}</strong>
      <span>{tp(locale, 'progress.days.active', activeMonth)}</span>
    </div>
    <!-- Racha con el récord debajo: mismo dato que antes, sin tarjeta propia. -->
    <div class="card">
      <strong>{progress.streak.current}</strong>
      <span>{tp(locale, 'progress.streak.days', progress.streak.current)}</span>
      <small class="rec">{t(locale, 'progress.summary.record')}: {progress.streak.longest}</small>
    </div>
  </section>

  <!-- Actividad: meta semanal suave (sin frases si no se cumple), rejilla de 12
       semanas y palabras practicadas. -->
  <section class="activity" aria-labelledby="activity-h">
    <div class="act-head">
      <h2 id="activity-h" class="act-title">{t(locale, 'progress.activity')}</h2>
      <div class="goal">
        <label for="weekly-goal">{t(locale, 'progress.goal')}</label>
        <select id="weekly-goal" value={goal} on:change={onGoal}>
          {#each [1, 2, 3, 4, 5, 6, 7] as n}<option value={n}>{n}</option>{/each}
        </select>
        <span class="goal-week">{weekLine}</span>
      </div>
    </div>
    <ActivityGrid {cells} {locale} label={gridLabel} />
    {#if words || hizCount}
      <p class="words">
        {#if words}<span><strong>{words}</strong> {tp(locale, 'progress.words', words)}</span>{/if}
        {#if hizCount}<a href={hizHref}>{t(locale, 'hiz.title')}: {hizCount}</a>{/if}
      </p>
    {/if}
  </section>

  <section class="review-card">
    <div class="review-txt">
      <strong>{t(locale, 'review.title')}</strong>
      <span>{reviewLine}</span>
      {#if graduated}<span>{tp(locale, 'review.graduated', graduated)}</span>{/if}
    </div>
    <!-- Sin nada que repasar no se invita a repasar: solo un enlace a la página
         (allí sigue el refuerzo opcional). -->
    {#if dueToday}
      <a class="btn btn-primary" href={`/${locale}/repaso/`}>{t(locale, 'review.start')}</a>
    {:else}
      <a class="review-more" href={`/${locale}/repaso/`}>{t(locale, 'review.title')} <span class="icon-direction-aware" aria-hidden="true">→</span></a>
    {/if}
  </section>

  <!-- Copia de seguridad: fila discreta. El botón destacado de la página es el de
       aprender (Continuar, o el repaso si hay pendientes), no este. -->
  <div class="backup">
    <button class="link-btn" type="button" on:click={openExport}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></svg>
      {t(locale, 'progress.export.title')}
    </button>
    <span class="sep" aria-hidden="true">·</span>
    <button class="link-btn" type="button" on:click={openImport}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3" /><path d="m7 8 5-5 5 5" /><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></svg>
      {t(locale, 'progress.import.title')}
    </button>
  </div>
{/if}

{#if showSync}
  <section class="sync">
    <div class="sync-txt">
      <strong>{t(locale, 'sync.title')}</strong>
      <span>{t(locale, enAndroid ? 'sync.hint.android' : 'sync.hint')}</span>
    </div>
    <button
      class="btn {syncOn ? 'btn-primary' : 'btn-secondary'}"
      aria-pressed={syncOn}
      on:click={toggleSync}
    >{syncOn ? t(locale, 'sync.on') : t(locale, 'sync.off')}</button>
  </section>
{/if}
{#if showRate}
  <!-- Sin clase .app-promo: esa la oculta `.is-native-app` y esta fila existe
       precisamente PARA la app. Sin mención a otras plataformas (2.3.10). -->
  <section class="rate">
    <div class="rate-txt">
      <strong>{t(locale, 'app.rate')}</strong>
      <span>{t(locale, 'app.rate.hint')}</span>
    </div>
    <a class="btn btn-secondary" href={RATE_URL} rel="noopener" aria-label={t(locale, 'app.rate')}>★</a>
  </section>
{/if}

{#if modalMode === 'export'}
  <div class="modal-overlay" on:click={closeModal} role="presentation"></div>
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_noninteractive_element_interactions -->
  <dialog class="modal" aria-labelledby="modal-h" use:asModal on:click={clickOutside} on:close={() => (modalMode = 'none')}>
    <!-- svelte-ignore a11y_autofocus -->
    <h3 id="modal-h" tabindex="-1" autofocus>{t(locale, 'progress.export.title')}</h3>
    <textarea readonly aria-labelledby="modal-h" value={exportedHash}></textarea>
    <p class="help">{t(locale, 'progress.export.help')}</p>
    <p class="copied" role="status">{copied ? `${t(locale, 'common.copy')} ✓` : ''}</p>
    <div class="actions">
      <button class="btn btn-primary" on:click={() => copyHash()} disabled={!exportedHash}>{t(locale, 'progress.export.copy')}</button>
      {#if canDownload}<button class="btn btn-secondary" on:click={downloadHash} disabled={!exportedHash}>{t(locale, 'progress.export.download')}</button>{/if}
      <button class="btn btn-secondary" on:click={shareHash} disabled={!exportedHash}>{t(locale, 'progress.export.share')}</button>
      <button class="btn btn-secondary" on:click={closeModal}>{t(locale, 'common.close')}</button>
    </div>
  </dialog>
{/if}

{#if modalMode === 'import'}
  <div class="modal-overlay" on:click={closeModal} role="presentation"></div>
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_noninteractive_element_interactions -->
  <dialog class="modal" aria-labelledby="modal-h" use:asModal on:click={clickOutside} on:close={() => (modalMode = 'none')}>
    <!-- svelte-ignore a11y_autofocus -->
    <h3 id="modal-h" tabindex="-1" autofocus>{t(locale, 'progress.import.title')}</h3>
    {#if saveFailed}<p role="alert">{t(locale, 'guest.banner')}</p>{/if}
    {#if importError}<p role="alert">{t(locale, 'progress.import.invalid')}</p>{/if}
    <textarea
      aria-labelledby="modal-h"
      bind:value={importValue}
      placeholder="P1.eJyrVkpJ…"
      on:dragover|preventDefault
      on:drop={onDrop}
    ></textarea>
    <div class="actions">
      <button class="btn btn-primary" on:click={handleImport} disabled={!importValue.trim()}>
        {t(locale, 'progress.import.do')}
      </button>
      <button class="btn btn-secondary" on:click={closeModal}>{t(locale, 'common.cancel')}</button>
    </div>
  </dialog>
{/if}

<style>
  .sync {
    display: flex; align-items: center; justify-content: space-between;
    gap: var(--s-4); flex-wrap: wrap;
    padding: var(--s-4) var(--s-5);
    border: 1px solid var(--c-border); border-radius: var(--r-lg);
    background: var(--c-bg-alt);
  }
  .sync-txt { display: grid; gap: 2px; max-inline-size: 46ch; }
  .sync-txt span { color: var(--c-text-muted); font-size: 0.9rem; }

  .rate {
    display: flex; align-items: center; justify-content: space-between;
    gap: var(--s-4); flex-wrap: wrap;
    padding: var(--s-4) var(--s-5);
    border: 1px solid var(--c-border); border-radius: var(--r-lg);
    background: var(--c-bg-alt);
  }
  .rate-txt { display: grid; gap: 2px; }

  /* Sin márgenes propios: las piezas van juntas en el .dash de la página (gap de
     16 px); el hueco entre secciones lo pone el grid de .progreso. */
  /* Repaso: mismo aspecto que .sync/.rate; neutro aunque haya pendientes. */
  .review-card {
    display: flex; align-items: center; justify-content: space-between;
    gap: var(--s-4); flex-wrap: wrap;
    padding: var(--s-4) var(--s-5);
    border: 1px solid var(--c-border); border-radius: var(--r-lg);
    background: var(--c-bg-alt);
  }
  .review-txt { display: grid; gap: 2px; }
  .review-txt span { color: var(--c-text-muted); font-size: 0.9rem; }
  .review-card .btn { text-decoration: none; }
  .review-more { color: var(--c-text); font-weight: 600; text-underline-offset: 0.2em; }
  .review-more:hover { color: var(--c-red); }
  .review-more span { display: inline-block; }
  .rate-txt span { color: var(--c-text-muted); font-size: 0.9rem; }
  .rate .btn { text-decoration: none; font-size: 1.1rem; line-height: 1; }

  /* «Continuar»: la tarjeta que abre la página (borde inicial ikurriña, como la
     tarjeta de unidad del índice de nivel; a la derecha en RTL). */
  .next-card {
    position: relative; isolation: isolate; overflow: hidden;
    display: grid; gap: var(--s-2);
    padding: var(--s-5); padding-inline-start: calc(var(--s-5) + 4px);
    border: 1px solid var(--c-border); border-radius: var(--r-lg);
    background: var(--c-bg); box-shadow: var(--sh-card);
  }
  .next-card::before { content: ""; position: absolute; inset-inline-start: 0; inset-block: 0; inline-size: 4px; background: var(--grad-ikurri-edge); }
  .next-ctx { margin: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--s-2); color: var(--c-text-muted); font-size: 0.92rem; }
  .next-ctx .eyebrow { font-size: var(--t-eyebrow); font-weight: 600; letter-spacing: var(--tr-wide); text-transform: uppercase; }
  .next-title { margin: 0; font-family: var(--ff-sans); font-size: clamp(1.25rem, 2.5vw, 1.6rem); font-weight: 700; line-height: 1.2; letter-spacing: var(--tr-tight); }
  .next-meta { margin: 0; color: var(--c-text-muted); font-size: 0.92rem; }
  .next-actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s-3) var(--s-5); margin-block-start: var(--s-2); }
  .next-actions .btn { text-decoration: none; }
  @media (max-width: 540px) { .next-actions .btn { inline-size: 100%; } }

  .banner { padding: var(--s-3) var(--s-4); background: var(--c-green-soft); color: var(--c-green-strong); border-radius: var(--r-md); }
  .summary { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: var(--s-3); }
  .summary .card { display: grid; gap: var(--s-1); text-align: center; }
  .summary strong { font-size: 2rem; }
  .summary span { color: var(--c-text-muted); font-size: 0.9rem; }
  /* «/65» junto a la cifra: pequeño y apagado. */
  .summary .of { font-size: 0.5em; font-weight: 500; color: var(--c-text-muted); margin-inline-start: 2px; }
  /* Mayúscula inicial sin claves nuevas (el span es ítem de grid: bloque). Neutro
     donde ya va en mayúscula (alemán) y en escrituras sin caja. */
  .summary span::first-letter, .summary .rec::first-letter { text-transform: uppercase; }
  .summary .rec { color: var(--c-text-muted); font-size: 0.78rem; }

  /* Actividad: misma tarjeta que el resto; geometría estable (la rejilla mide
     siempre lo mismo) para que el alto reservado acierte. */
  .activity {
    display: grid; gap: var(--s-3);
    padding: var(--s-4) var(--s-5);
    border: 1px solid var(--c-border); border-radius: var(--r-lg);
    background: var(--c-bg);
  }
  .act-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--s-2) var(--s-4); }
  .act-title { margin: 0; font-family: var(--ff-sans); font-size: 1rem; font-weight: 700; letter-spacing: -0.005em; }
  .goal { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s-2) var(--s-3); min-block-size: 44px; font-size: 0.92rem; }
  /* 16 px: con menos, el WebView de iOS amplía la página al enfocar el control. */
  .goal select {
    font: inherit; font-size: 16px; min-block-size: 44px; min-inline-size: 4.5rem;
    padding-block: 0; padding-inline: var(--s-3);
    border: 1px solid var(--c-border-strong); border-radius: var(--r-md);
    background: var(--c-bg); color: var(--c-text);
  }
  .goal select:focus-visible { outline: 2px solid var(--c-red); outline-offset: 2px; }
  .goal-week { color: var(--c-text-muted); }
  .words { margin: 0; display: flex; flex-wrap: wrap; gap: var(--s-1) var(--s-4); color: var(--c-text-muted); font-size: 0.92rem; }
  .words strong { color: var(--c-text); font-weight: 700; }
  .words a { color: var(--c-text); font-weight: 600; text-underline-offset: 0.2em; }
  .words a:hover { color: var(--c-red); }
  /* Botones de texto subrayado (fila de copia y acciones secundarias). */
  .link-btn {
    display: inline-flex; align-items: center; gap: var(--s-2); min-block-size: 44px; padding: 0;
    color: var(--c-text); text-decoration: underline; text-underline-offset: 0.2em; text-decoration-thickness: 1px; font-weight: 500;
  }
  .link-btn:hover { color: var(--c-red); }
  .link-btn svg { color: var(--c-text-muted); flex-shrink: 0; }
  .backup { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s-2) var(--s-3); font-size: 0.92rem; }
  .backup .sep { color: var(--c-text-dim); }
  /* Móvil: cada pieza con la misma forma en todos los idiomas (si no, el texto
     decide si el botón baja de línea y el alto cambia, y el hueco que la página
     reserva para el resumen deja de acertar). Repaso en columna con el botón a
     todo el ancho, como «Continuar»; la copia en dos filas; las etiquetas de las
     cifras con sitio para dos líneas. */
  @media (max-width: 540px) {
    .backup { flex-direction: column; align-items: flex-start; gap: 0; }
    .backup .sep { display: none; }
    .review-card { flex-direction: column; align-items: stretch; }
    .review-card .btn { inline-size: 100%; }
    .review-more { display: inline-flex; align-items: center; min-block-size: 44px; }
    .summary span { min-block-size: 2lh; }
    /* Meta: la etiqueta en su línea y debajo el selector con la cuenta, igual en todos los idiomas. */
    .goal { display: grid; grid-template-columns: auto 1fr; }
    .goal label { grid-column: 1 / -1; }
  }
  /* Botones del modal. */
  .actions { display: flex; flex-wrap: wrap; gap: var(--s-3); margin-block: var(--s-4); }
  .modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.4); z-index: 100; }
  .modal { position: fixed; inset: 50% auto auto 50%; transform: translate(-50%, -50%); inline-size: min(90vw, 600px); padding: var(--s-5); border: 0; border-radius: var(--r-lg); z-index: 101; box-shadow: 0 12px 40px rgba(0,0,0,0.2); }
  .modal { margin: 0; max-block-size: calc(100dvh - 2rem); overflow: auto; }
  .modal::backdrop { background: transparent; } /* el velo ya lo pone .modal-overlay */
  .modal h3 { margin: 0 0 var(--s-3); }
  .modal h3:focus { outline: none; }
  .copied { margin: var(--s-2) 0 0; color: var(--c-green-strong); font-weight: 600; }
  .copied:empty { margin: 0; }
  .modal textarea { inline-size: 100%; min-block-size: 140px; padding: var(--s-3); border: 1px solid var(--c-control); border-radius: var(--r-md); font-family: ui-monospace, monospace; font-size: 0.875rem; }
  .help { color: var(--c-text-muted); font-size: 0.9rem; }
</style>
