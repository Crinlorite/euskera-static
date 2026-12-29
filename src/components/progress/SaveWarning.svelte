<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '../../i18n/ui';
  import type { LocaleCode } from '../../i18n/config';
  import { hasUnsavedProgress, SAVED_EVENT } from '../../stores/progress';

  // Aviso mientras lo de esta visita no quepa en el dispositivo: sin él se veía la
  // lección completada y al día siguiente no estaba.
  export let locale: LocaleCode;
  let unsaved = false;

  onMount(() => {
    const look = () => { unsaved = hasUnsavedProgress(); };
    look();
    window.addEventListener(SAVED_EVENT, look);
    return () => window.removeEventListener(SAVED_EVENT, look);
  });
</script>

{#if unsaved}
  <p class="unsaved" role="alert">{t(locale, 'guest.banner')} <a href={`/${locale}/progreso/`}>{t(locale, 'progress.export.title')}</a></p>
{/if}

<style>
  .unsaved {
    position: sticky;
    inset-block-end: var(--s-3);
    z-index: 2;
    margin: 0;
    padding: var(--s-3);
    border: 1px solid var(--c-border);
    border-inline-start: 4px solid var(--c-red);
    border-radius: 8px;
    background: var(--c-bg);
  }
</style>
