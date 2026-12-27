import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';
import * as gimnasio from '../src/lib/gimnasio.mjs';

// Ejecuta el guion del gimnasio de pronunciación con un micrófono de mentira y sin el
// modelo de voz. Los `$:` corren una sola vez: aquí la frase se mira con `index`.
const fuente = readFileSync(new URL('../src/components/exercises/MintzamenaGym.svelte', import.meta.url), 'utf8');
const guion = stripTypeScriptTypes(fuente.split('<script lang="ts">')[1].split('</script>')[0]
  .replace(/^  import .*;$/gm, '').replace('export let locale', 'let locale'));

const espera = () => new Promise(setImmediate);

function gimnasioDePrueba({ permiso = [], modulo, sinProcesador } = {}) {
  const pistas = [], contextos = [], nodos = [];
  const cuenta = { transcritas: 0 };
  const entorno = {
    ...gimnasio, cuenta, URL, Blob, performance, setTimeout, clearTimeout,
    audioManifest: { 'kaixo mundua': '', 'egun on denoi': '' },
    t: (_, k) => k, tf: (_, k) => k, tick: async () => {},
    requestAnimationFrame: (f) => setImmediate(f),
    onDestroy(f) { cuenta.salir = f; },
    navigator: { mediaDevices: { async getUserMedia() {
      const pista = { abierta: true, stop() { this.abierta = false; } };
      await permiso[pistas.length];
      pistas.push(pista);
      return { getTracks: () => [pista] };
    } } },
    AudioContext: class {
      sampleRate = 16000;
      audioWorklet = modulo && { addModule: () => modulo };
      constructor() { contextos.push(this); }
      createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
      createScriptProcessor() {
        if (sinProcesador) throw new Error('sin procesador');
        const nodo = { connect() {}, disconnect() {} };
        nodos.push(nodo);
        return nodo;
      }
      async close() { this.cerrado = true; }
    },
    AudioWorkletNode: class { port = {}; constructor() { nodos.push(this); } connect() {} disconnect() {} },
  };
  const g = runInNewContext(`${guion}
    phase = 'ready';
    transcriber = async () => { cuenta.transcritas++; return { text: target }; };
    ({ startRec, stopRec, next, reshuffle, fase: () => phase, index: () => idx, hits: () => hits })
  `, entorno, { filename: 'MintzamenaGym.svelte' });
  return { ...g, cuenta, pistas, contextos, nodos, abiertas: () => pistas.filter((p) => p.abierta).length };
}

// Medio segundo de silencio (el ruido de fondo) y medio de voz.
const voz = () => Float32Array.from({ length: 16000 }, (_, i) => (i < 8000 ? 0 : 0.3 * Math.sin(i / 5)));

test('grabar, hablar y parar: se corrige y el micrófono queda cerrado', async () => {
  const g = gimnasioDePrueba({ modulo: Promise.resolve() });
  await g.startRec();
  assert.equal(g.fase(), 'recording');
  assert.equal(g.abiertas(), 1);
  g.nodos[0].port.onmessage({ data: voz() });
  g.stopRec();
  assert.equal(g.abiertas(), 0);
  await new Promise((r) => setTimeout(r, 250));
  assert.equal(g.fase(), 'result');
  assert.ok(g.hits().length >= 2 && g.hits().every(Boolean));
});

test('pasar de frase o salir grabando cierra el micrófono', async () => {
  for (const accion of ['next', 'reshuffle', 'salir']) {
    const g = gimnasioDePrueba();
    await g.startRec();
    if (accion === 'salir') g.cuenta.salir(); else g[accion]();
    assert.equal(g.abiertas(), 0, accion);
    assert.ok(g.contextos.every((c) => c.cerrado), accion);
  }
});

test('pulsar «Grabar» dos veces seguidas no deja un micrófono abierto', async () => {
  const g = gimnasioDePrueba({ modulo: Promise.resolve() });
  await Promise.all([g.startRec(), g.startRec()]);
  assert.equal(g.fase(), 'recording');
  assert.equal(g.abiertas(), 1);
  g.next();
  assert.equal(g.abiertas(), 0);
  assert.ok(g.contextos.every((c) => c.cerrado));
});

test('si el permiso llega después de salir o de pasar de frase, no se graba', async () => {
  for (const accion of ['next', 'salir']) {
    const permiso = Promise.withResolvers();
    const g = gimnasioDePrueba({ permiso: [permiso.promise] });
    const abriendo = g.startRec();
    if (accion === 'salir') g.cuenta.salir(); else g.next();
    permiso.resolve();
    await abriendo;
    assert.equal(g.abiertas(), 0, accion);
    assert.equal(g.fase(), 'ready', accion);
  }
});

test('pasar de frase mientras se abre el micrófono no acaba en un error', async () => {
  for (const cargado of [true, false]) {
    const modulo = Promise.withResolvers();
    const g = gimnasioDePrueba({ modulo: modulo.promise });
    const abriendo = g.startRec();
    await espera();
    g.next();
    if (cargado) modulo.resolve(); else modulo.reject(new Error('cerrado'));
    await abriendo;
    assert.equal(g.fase(), 'ready');
    assert.equal(g.index(), 1);
    assert.equal(g.abiertas(), 0);
  }
});

test('si no se puede grabar, se avisa y el micrófono queda cerrado', async () => {
  const g = gimnasioDePrueba({ sinProcesador: true });
  await g.startRec();
  assert.equal(g.fase(), 'error');
  assert.equal(g.abiertas(), 0);
});

test('pasar de frase mientras se analiza no corrige la frase nueva con la grabación anterior', async () => {
  const g = gimnasioDePrueba({ modulo: Promise.resolve() });
  await g.startRec();
  g.nodos[0].port.onmessage({ data: voz() });
  g.stopRec();
  assert.equal(g.fase(), 'thinking');
  g.next();
  await new Promise((r) => setTimeout(r, 250));
  assert.equal(g.fase(), 'ready');
  assert.equal(g.cuenta.transcritas, 0);
  assert.equal(g.hits().length, 0);
});

test('«Barajar» mientras se abre el micrófono, se graba o se analiza deja listo para grabar', async () => {
  const g = gimnasioDePrueba({ modulo: Promise.resolve() });
  const abriendo = g.startRec();
  g.reshuffle();
  await abriendo;
  assert.equal(g.fase(), 'ready', 'abriendo');
  await g.startRec();
  g.reshuffle();
  assert.equal(g.fase(), 'ready', 'grabando');
  await g.startRec();
  g.nodos.at(-1).port.onmessage({ data: voz() });
  g.stopRec();
  assert.equal(g.fase(), 'thinking');
  g.reshuffle();
  await new Promise((r) => setTimeout(r, 250));
  assert.equal(g.fase(), 'ready', 'analizando: si no, el botón de grabar se queda apagado');
  assert.equal(g.cuenta.transcritas, 0);
  assert.equal(g.abiertas(), 0);
});
