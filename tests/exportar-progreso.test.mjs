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

function panel(esperaCodigo = []) {
  const disco = { lecciones: 1 };
  const window = new EventTarget();
  const no = () => false;
  let montar;
  const p = runInNewContext(`let index, today, progress, locale = 'es'; ${copia}
    ({ exportar: ${boton}, codigo: () => exportedHash, modo: () => modalMode })`, {
    window, PROGRESS_EVENT: 'kaixo:progress', URL_VALORAR_ANDROID: '',
    onMount(f) { montar = f; },
    canRequestReview: no, canCloudSync: no, isCloudSyncEnabled: no, nativePlatform: no,
    isStorageAvailable: () => true, readIndex: () => ({}), appStoreReviewUrl: () => '', t: (_, k) => k,
    todayKey: () => '2026-12-27',
    getProgress: () => ({ ...disco }), exportHash: async (x) => { await esperaCodigo.shift(); return `P1.${x.lecciones}`; },
  });
  return { ...p, abrir: () => montar(), disco, window };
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
