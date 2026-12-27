import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';

// Ejecuta el guion del formulario de contacto con un antirrobots de mentira.
const fuente = readFileSync(new URL('../src/components/feedback/FeedbackForm.svelte', import.meta.url), 'utf8');
const guion = stripTypeScriptTypes(fuente.split('<script lang="ts">')[1].split('</script>')[0]
  .replace(/^  import .*;$/gm, '').replace('export let locale', 'let locale'));

function formulario() {
  const widgets = new Map();          // id → { caja, resolver }
  const enviados = [];
  const cuenta = {};
  let montar;
  const window = { turnstile: {
    render(caja, o) { const id = `w${widgets.size + enviados.length}`; widgets.set(id, { caja, resolver: () => o.callback(`token-${id}`) }); return id; },
    remove(id) { widgets.delete(id); },
    reset() {},
  } };
  const p = runInNewContext(`${guion}
    ({ handleSubmit, reset, puedeEnviar: () => !!turnstileToken, error: () => error,
       escribir() { title = 'Un título'; description = 'Una descripción bien larga'; },
       pintar() { turnstileEl = result ? null : (turnstileEl ?? {}); return turnstileEl; } })`, {
    window, SITE_KEY: 'clave', location: { pathname: '/' }, navigator: { userAgent: '' },
    ui: (_, k) => k, onMount(f) { montar = f; }, onDestroy(f) { cuenta.salir = f; },
    // Svelte cambia la pantalla en el tick: quita la caja con el formulario y pone otra nueva.
    tick: async () => { p.pintar(); },
    async fetch(_, { body }) { enviados.push(JSON.parse(body).turnstileToken); return { ok: true, status: 200, json: async () => ({ publicId: 'EU-1', threadUrl: null }) }; },
  });
  p.pintar(); montar();
  return { ...p, widgets, enviados, cuenta };
}
const evento = { preventDefault() {} };

test('enviar un segundo mensaje: el antirrobots se vuelve a pintar y deja enviar', async () => {
  const f = formulario();
  f.escribir();
  [...f.widgets.values()][0].resolver();
  await f.handleSubmit(evento); f.pintar();
  assert.equal(f.enviados.length, 1);
  assert.equal(f.puedeEnviar(), false);

  await f.reset();
  assert.equal(f.widgets.size, 1, 'un solo antirrobots, no dos');
  const nuevo = [...f.widgets.values()][0];
  assert.equal(nuevo.caja, f.pintar(), 'está en el formulario que se ve');
  nuevo.resolver();
  assert.ok(f.puedeEnviar());
  f.escribir();
  await f.handleSubmit(evento);
  assert.equal(f.enviados.length, 2);
  assert.notEqual(f.enviados[0], f.enviados[1], 'cada envío, con su propio código');

  f.pintar(); f.cuenta.salir();
  assert.equal(f.widgets.size, 0);
});
