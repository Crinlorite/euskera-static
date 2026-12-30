import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';

// Ejecuta la parte de copia de seguridad del panel de Progreso con un almacén de mentira.
const fuente = readFileSync(new URL('../src/components/progress/ProgressDashboard.svelte', import.meta.url), 'utf8');
const guion = stripTypeScriptTypes(fuente.split('<script lang="ts">')[1].split('</script>')[0]);
const copia = guion.slice(guion.indexOf("let exportedHash"));
const boton = fuente.match(/on:click=\{([^}]*(?:\}[^}]*)?)\}>\s*<svg[\s\S]*?<\/svg>\s*\{t\(locale, 'progress\.export\.title'\)\}/)[1];

function panel(esperaCodigo = [], nube = { on: false }, app = undefined) {
  const bajado = [];
  const disco = { lecciones: 1 };
  const window = new EventTarget();
  const no = () => false;
  let montar;
  const p = runInNewContext(`let index, today, progress, locale = 'es'; ${copia}
    ({ exportar: ${boton}, bajar: downloadHash, puedeBajar: () => canDownload, codigo: () => exportedHash, modo: () => modalMode, sync: () => syncOn, aviso: () => banner })`, {
    window, PROGRESS_EVENT: 'kaixo:progress', SAVED_EVENT: 'kaixo:saved', URL_VALORAR_ANDROID: '',
    onMount(f) { montar = f; },
    canRequestReview: no, canCloudSync: no, isCloudSyncEnabled: () => nube.on, nativePlatform: () => app, setTimeout: () => 0, hasUnsavedProgress: () => !!disco.lleno,
    // Como el de verdad: el logro nuevo avisa en el acto y el panel se repinta.
    unlockAchievements: () => { window.dispatchEvent(new Event('kaixo:progress')); },
    Blob: class { constructor(x) { bajado.push(...x); } }, URL: { createObjectURL: no, revokeObjectURL: no }, Date,
    document: { createElement: () => ({ click() {}, remove() {} }), body: { appendChild() {} } },
    isStorageAvailable: () => true, readIndex: () => ({}), appStoreReviewUrl: () => '', t: (_, k) => k,
    todayKey: () => '2026-12-27',
    getProgress: () => ({ ...disco }), exportHash: async (x) => { await esperaCodigo.shift(); return `P1.${x.lecciones}`; },
  });
  return { ...p, abrir: () => montar(), disco, window, bajado, nube };
}
const espera = () => new Promise(setImmediate);

test('exportar tras estudiar en otra pestaña: el código lleva la lección nueva', async () => {
  const p = panel();
  p.abrir(); await espera();
  assert.equal(p.codigo(), 'P1.1');
  p.disco.lecciones = 2;              // otra pestaña guarda y este panel no se entera
  p.exportar(); await espera();
  assert.equal(p.modo(), 'export');
  assert.equal(p.codigo(), 'P1.2');
});

test('con el diálogo ya abierto, lo que guarda otra pestaña también entra', async () => {
  const p = panel();
  const cerrar = p.abrir(); p.exportar(); await espera();
  p.disco.lecciones = 2;
  p.window.dispatchEvent(new Event('storage')); await espera();
  assert.equal(p.codigo(), 'P1.2');
  cerrar();                           // al salir de la página deja de escuchar
  p.disco.lecciones = 3;
  p.window.dispatchEvent(new Event('storage')); await espera();
  assert.equal(p.codigo(), 'P1.2');
});

test('si el primer cálculo acaba después del segundo, no pisa el código nuevo', async () => {
  const lento = Promise.withResolvers();
  const p = panel([lento.promise]);
  p.abrir();
  p.disco.lecciones = 2;
  p.exportar(); await espera();
  lento.resolve(); await espera();
  assert.equal(p.codigo(), 'P1.2');
});

test('mientras se recalcula no hay código que copiar: el de antes ya no vale', async () => {
  const lento = Promise.withResolvers();
  const p = panel([null, lento.promise]);
  p.abrir(); await espera();
  p.disco.lecciones = 2;
  p.exportar();
  assert.equal(p.codigo(), '');
  lento.resolve(); await espera();
  assert.equal(p.codigo(), 'P1.2');
  // Los tres botones esperan a que lo haya.
  assert.equal(fuente.match(/disabled=\{!exportedHash\}/g).length, 3);
});

test('descargar guarda el código aunque el logro de exportar repinte el panel', async () => {
  const p = panel();
  p.abrir(); await espera();
  p.bajar();
  assert.deepEqual(p.bajado, ['P1.1']);
});

test('si la copia se apaga desde otro dispositivo, el interruptor lo enseña', async () => {
  const p = panel([], { on: true });
  p.abrir(); await espera();
  assert.equal(p.sync(), true);
  p.nube.on = false;
  p.window.dispatchEvent(new Event('kaixo:progress')); await espera();
  assert.equal(p.sync(), false);
});

test('si el guardado deja de caber con la página abierta se avisa, y se quita cuando cabe', async () => {
  const p = panel();
  const cerrar = p.abrir(); await espera();
  assert.equal(p.aviso(), '');
  const guarda = (lleno) => { p.disco.lleno = lleno; p.window.dispatchEvent(new Event('kaixo:saved')); };
  guarda(true); assert.equal(p.aviso(), 'guest.banner');
  guarda(false); assert.equal(p.aviso(), '');
  cerrar(); guarda(true); assert.equal(p.aviso(), '');
});

test('en las apps no se ofrece «Descargar», que allí no baja nada; en el navegador, sí', async () => {
  for (const [app, sale] of [['ios', false], ['android', false], [undefined, true]]) {
    const p = panel([], undefined, app);
    p.abrir(); await espera();
    assert.equal(p.puedeBajar(), sale, String(app));
  }
  assert.match(fuente, /\{#if canDownload\}<button[^\n]*progress\.export\.download[^\n]*\{\/if\}/);
});
