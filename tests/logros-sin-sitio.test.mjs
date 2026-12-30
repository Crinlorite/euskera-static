import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';

// La parte de Logros que escucha los cambios, con el almacén de verdad y un disco casi lleno.
const fuente = readFileSync(new URL('../src/components/progress/Achievements.svelte', import.meta.url), 'utf8');
const guion = stripTypeScriptTypes(fuente.split('<script lang="ts">')[1].split('</script>')[0]);
const escucha = guion.slice(guion.indexOf('onMount('), guion.indexOf('let activeFilter'));

test('con poco sitio, lo importado se guarda aunque los logros nuevos no quepan', async () => {
  const disco = new Map();
  let sitio = Infinity;
  const pon = (n, value) => Object.defineProperty(globalThis, n, { value, configurable: true, writable: true });
  pon('window', new EventTarget());
  pon('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
  pon('localStorage', {
    getItem: (k) => disco.get(k) ?? null, removeItem: (k) => disco.delete(k),
    setItem(k, v) { if (v.length > sitio) throw new Error('QuotaExceededError'); disco.set(k, v); },
  });
  const store = await import('../src/stores/progress.ts');
  const copia = store.emptyProgress();
  copia.lessons = { 'l-1': { status: 'completed', exercises: {} }, 'l-2': { status: 'read', exercises: {} } };
  const codigo = await store.exportHash(copia);

  let montar;
  runInNewContext(`let lessonsByUnit = {}, unitsByLevel = {}, unlockedIds = [], unlockedAt = {}; ${escucha}`, {
    ...store, window, queueMicrotask, readIndex: () => ({}), onMount(f) { montar = f; },
    evaluate: (p) => (Object.keys(p.lessons).length ? ['first-step', 'otro-logro', 'y-otro-mas'] : []),
  });
  const cerrar = montar();
  sitio = JSON.stringify(copia).length + 20;
  assert.equal((await store.importHash(codigo)).ok, true);
  const guardado = () => JSON.parse(disco.get(store.STORAGE_KEY));
  assert.deepEqual(Object.keys(guardado().lessons).sort(), ['l-1', 'l-2']);
  // Cuando hay sitio, los logros se guardan también.
  sitio = Infinity;
  await new Promise(setImmediate);
  store.saveNow();
  assert.deepEqual(Object.keys(guardado().achievements).sort(), ['first-step', 'otro-logro', 'y-otro-mas']);
  cerrar();
});
