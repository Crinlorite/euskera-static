import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';

const lee = (r) => readFileSync(new URL(r, import.meta.url), 'utf8');
const espera = () => new Promise(setImmediate);

// Un reproductor de mentira: `suena` decide si arranca; `pause` interrumpe lo pendiente.
function reproductor(red) {
  return class {
    pause() { this.corta?.(new Error('AbortError')); }
    play() { red.ultimo = this; return new Promise((ok, no) => { this.corta = no; if (red.lento) return; red.hay ? ok() : no(new Error('sin red')); }); }
  };
}

test('la voz del teléfono entra si la grabación no puede sonar, y no si se ha pedido otra', async () => {
  const red = { hay: false };
  const cuerpo = stripTypeScriptTypes(lee('../src/lib/audio.ts')).replace(/^import .*$/m, '').replaceAll('export ', '');
  const playEu = runInNewContext(`${cuerpo}; playEu`, { manifest: { kaixo: 'a.mp3', agur: 'b.mp3' }, Audio: reproductor(red) });
  const dicho = [];
  const di = (x) => playEu(x, () => dicho.push(x));
  assert.equal(di('Kaixo'), true); await espera();
  assert.deepEqual(dicho, ['Kaixo']);
  red.hay = true; di('Agur'); await espera();
  assert.deepEqual(dicho, ['Kaixo']);
  red.lento = true; di('Kaixo'); di('Agur'); await espera(); // la segunda corta a la primera
  assert.deepEqual(dicho, ['Kaixo']);
  // Sin grabación: la anterior, que aún se descargaba, tampoco puede sonar luego.
  assert.equal(di('ez dago'), false); red.ultimo.corta(new Error('sin red')); await espera();
  assert.deepEqual(dicho, ['Kaixo']);
});

test('el simulacro solo gasta una escucha cuando el audio empieza a sonar', async () => {
  const f = lee('../src/components/exercises/SimulakroGenerator.svelte');
  const guion = stripTypeScriptTypes(f.slice(f.indexOf('  let lsPlays = 0'), f.indexOf('  $: lsMax')) + f.slice(f.indexOf('  function playListening'), f.indexOf('  const AUTO_N')));
  const red = { hay: false };
  const s = runInNewContext(`let lsMax = 2, exam = { listening: { audio: 'x.mp3' } }; ${guion}
    ({ pulsa: playListening, ve: () => [lsPlays, lsPlaying, lsFailed], acaba: () => lsAudio.onended() })`, { Audio: reproductor(red) });
  for (let i = 0; i < 3; i++) { s.pulsa(); await espera(); }
  assert.deepEqual([...s.ve()], [0, false, true]);
  red.hay = true;
  s.pulsa(); await espera();
  assert.deepEqual([...s.ve()], [1, true, false]);
  s.acaba(); s.pulsa(); await espera(); s.acaba();
  s.pulsa(); await espera(); // la tercera ya no
  assert.deepEqual([...s.ve()], [2, false, false]);
});
