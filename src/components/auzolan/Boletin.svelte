<script lang="ts">
  import { onMount } from 'svelte';
  import { TURNSTILE_SITE_KEY } from '../../lib/turnstile';

  export let locale = 'es';
  export let textos: Record<'correo' | 'idioma' | 'acepto' | 'boton' | 'nota' | 'revisa' | 'confirma' | 'botonConfirma' | 'hecho' | 'caducado' | 'malCorreo' | 'error', string>;

  // Dos pasos: el formulario pide el enlace y, al abrir ese enlace, la misma
  // página enseña el botón «Confirmar». El correo no entra en la lista antes.
  let paso: 'formulario' | 'revisa' | 'confirma' | 'hecho' = 'formulario';
  let correo = '';
  let idioma = locale === 'es' ? 'es' : 'en';
  let acepto = false;
  let enviando = false;
  let aviso = '';
  let token = '';
  let cajaTurnstile: HTMLDivElement | null = null;
  let widget: string | null = null;

  onMount(() => {
    const lee = () => {
      const m = location.hash.match(/^#c=([\w.-]+)$/);
      if (!m) return;
      token = m[1];
      aviso = '';
      paso = 'confirma';
      // El enlace lleva el correo dentro: fuera de la barra de direcciones y del historial.
      history.replaceState(history.state, '', location.pathname + location.search);
    };
    lee();
    // Desde el enlace del correo se llega por auzolan.crintech.pro, donde no está el
    // progreso de nadie: los enlaces de la página llevan de vuelta a la web de siempre.
    if (location.hostname === 'auzolan.crintech.pro') {
      for (const a of document.querySelectorAll('a[href^="/"]')) a.setAttribute('href', `https://euskera.crintech.pro${a.getAttribute('href')}`);
    }
    window.addEventListener('hashchange', lee);
    return () => window.removeEventListener('hashchange', lee);
  });

  // Como en «Me interesa»: Turnstile se carga solo al enviar, no al ver la página.
  function cargaTurnstile(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (window.turnstile) { resolve(); return; }
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('turnstile'));
      document.head.appendChild(s);
    });
  }

  async function pideToken(): Promise<string> {
    await cargaTurnstile();
    if (widget) { window.turnstile!.remove(widget); widget = null; }
    return new Promise((resolve, reject) => {
      const tope = setTimeout(() => reject(new Error('turnstile')), 60000);
      widget = window.turnstile!.render(cajaTurnstile!, {
        sitekey: TURNSTILE_SITE_KEY,
        theme: 'light',
        appearance: 'interaction-only',
        callback: (t: string) => { clearTimeout(tope); resolve(t); },
        'error-callback': () => { clearTimeout(tope); reject(new Error('turnstile')); },
      });
    });
  }

  const manda = (ruta: string, cuerpo: unknown) => fetch(ruta, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });

  async function apunta(e: Event) {
    e.preventDefault();
    if (enviando) return;
    aviso = '';
    enviando = true;
    try {
      const turnstileToken = await pideToken();
      const r = await manda('/api/boletin', { correo, idioma, locale, acepto, turnstileToken });
      if (r.ok) paso = 'revisa';
      else {
        const codigo = ((await r.json().catch(() => null)) as { error?: { code?: string } } | null)?.error?.code;
        aviso = codigo === 'correo' ? textos.malCorreo : textos.error;
      }
    } catch {
      aviso = textos.error;
    } finally {
      enviando = false;
    }
  }

  async function confirma() {
    if (enviando) return;
    aviso = '';
    enviando = true;
    try {
      const r = await manda('/api/boletin/confirmar', { token });
      if (r.ok) paso = 'hecho';
      else if (r.status === 410) { aviso = textos.caducado; paso = 'formulario'; }
      else aviso = textos.error;
    } catch {
      aviso = textos.error;
    } finally {
      enviando = false;
    }
  }
</script>

<div class="boletin">
  {#if aviso}<p class="fallo" role="alert">{aviso}</p>{/if}
  {#if paso === 'revisa'}
    <p class="bien" role="status">{textos.revisa}</p>
  {:else if paso === 'hecho'}
    <p class="bien" role="status">{textos.hecho}</p>
  {:else if paso === 'confirma'}
    <p>{textos.confirma}</p>
    <button type="button" class="btn btn-primary" on:click={confirma} disabled={enviando}>{textos.botonConfirma}</button>
  {:else}
    <form on:submit={apunta}>
      <label class="campo">
        <span>{textos.correo}</span>
        <input type="email" bind:value={correo} required maxlength="120" autocomplete="email" dir="ltr" />
      </label>
      <label class="campo">
        <span>{textos.idioma}</span>
        <select bind:value={idioma}>
          <option value="es" lang="es">Castellano</option>
          <option value="en" lang="en">English</option>
        </select>
      </label>
      <label class="acepto">
        <input type="checkbox" bind:checked={acepto} required />
        <span>{textos.acepto}</span>
      </label>
      <button class="btn btn-primary" disabled={enviando}>{textos.boton}</button>
    </form>
    <p class="nota">{textos.nota}</p>
  {/if}
  <div bind:this={cajaTurnstile}></div>
</div>

<style>
  .boletin, form { display: grid; gap: var(--s-3); justify-items: start; }
  .boletin p { margin: 0; line-height: 1.6; }
  .campo { display: grid; gap: var(--s-1); width: min(100%, 420px); font-weight: 600; }
  .campo input, .campo select {
    font: inherit; font-weight: 400; color: var(--c-text); background: var(--c-bg);
    border: 1px solid var(--c-border-strong); border-radius: 10px;
    padding: var(--s-2) var(--s-3); min-block-size: 44px; width: 100%; box-sizing: border-box;
  }
  .acepto { display: flex; gap: var(--s-2); align-items: flex-start; line-height: 1.5; cursor: pointer; }
  .acepto input { inline-size: 1.25rem; block-size: 1.25rem; margin: 0.1rem 0 0; flex: none; accent-color: var(--c-green); }
  .bien { font-weight: 600; color: var(--c-green); }
  .fallo { color: var(--c-red, #c0392b); }
  .boletin .nota { font-size: 0.85rem; color: var(--c-text-muted); }
</style>
