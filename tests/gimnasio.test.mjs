import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { MODELO, comoSuena, entendidas, hayVoz, limpiaModelos, palabras, veredicto } from '../src/lib/gimnasio.mjs';

const todo = (o, h) => entendidas(o, h).every(Boolean);

test('una frase bien reconocida se da entera por buena', () => {
  assert.deepEqual(entendidas('etxera noa', 'Etxera noa.'), [true, true]);
  assert.ok(todo('zer moduz?', 'Zer moduz?'));
  assert.ok(todo('aitona-amonak dira', 'Aitona-amonak dira.'));
});

test('una palabra mal acabada no pasa por buena', () => {
  assert.deepEqual(entendidas('etxera noa', 'Etxetik noa.'), [false, true]);
  assert.deepEqual(entendidas('etxera noa', 'Etxe noa.'), [false, true]);
  assert.deepEqual(entendidas('ogia nahi dut', 'Ogiak nahi ditut.'), [false, true, false]);
  assert.deepEqual(entendidas('mendira joan naiz', 'Mendira joan.'), [true, true, false]);
});

test('cuenta el orden y no vale una palabra repetida por dos', () => {
  assert.deepEqual(entendidas('bai eta ez', 'Ez eta bai.').filter(Boolean).length, 1);
  assert.deepEqual(entendidas('gero eta gero', 'Gero.').filter(Boolean).length, 1);
});

test('no castiga la ortografia de lo que suena igual', () => {
  assert.ok(todo('hartuko duzu', 'Artuko dusu!'));
  assert.ok(todo('hartza ikusi dut', 'Artsa ikusi dut.'));
  assert.ok(todo('oilo bat', 'ollo bat'));
  // pero s/tz/tx cambian la palabra: no son lo mismo
  assert.notEqual(comoSuena('hotza'), comoSuena('hosa'));
  assert.notEqual(comoSuena('atso'), comoSuena('atxo'));
});

test('admite que el reconocedor parta o junte palabras', () => {
  assert.ok(todo('wifia dago', 'Wi fi a dago.'));
  assert.ok(todo('egun on denoi', 'Egunon denoi.'));
  assert.ok(todo('esadazu mesedez', 'Esa dazu mesedez.'));
});

test('sin nada oido, o ruido, no entiende nada y no falla', () => {
  assert.deepEqual(entendidas('kaixo denoi', ''), [false, false]);
  assert.deepEqual(entendidas('kaixo denoi', '...'), [false, false]);
  assert.deepEqual(entendidas('', 'kaixo'), []);
  assert.deepEqual(palabras(null), []);
});

test('distingue la voz del silencio y del ruido de fondo', () => {
  const onda = (a, n = 16000) => Float32Array.from({ length: n }, (_, i) => a * Math.sin(i / 12));
  assert.equal(hayVoz(new Float32Array(16000)), false);
  assert.equal(hayVoz(onda(0.004)), false);
  assert.equal(hayVoz(onda(0.05)), true);
  // una palabra corta en medio de un silencio largo cuenta
  const corta = new Float32Array(48000);
  corta.set(onda(0.06, 4000), 20000);
  assert.equal(hayVoz(corta), true);
  assert.equal(hayVoz(new Float32Array(100)), false);
});

test('el veredicto', () => {
  assert.equal(veredicto([true, true]), 'all');
  assert.equal(veredicto([true, true, false]), 'most');
  assert.equal(veredicto([true, false, false]), 'some');
  assert.equal(veredicto([false]), 'none');
  assert.equal(veredicto([]), 'none');
});

test('el gimnasio no puntua el examen', () => {
  const gym = readFileSync(new URL('../src/components/exercises/MintzamenaGym.svelte', import.meta.url), 'utf8');
  assert.ok(!/dispatch|setProgress|saveExercise|stores\/progress/.test(gym));
});

/** CacheStorage de mentira: { nombre: [rutas] }. */
function cajas(inicial) {
  const C = new Map(Object.entries(inicial).map(([n, r]) => [n, new Set(r)]));
  return {
    C,
    keys: async () => [...C.keys()],
    open: async (n) => ({
      keys: async () => [...C.get(n)].map((p) => ({ url: `https://x${p}` })),
      delete: async (r) => C.get(n).delete(new URL(r.url).pathname),
    }),
  };
}

test('quien tenia el modelo viejo se queda solo con el nuevo, una vez', async () => {
  const c = cajas({
    'transformers-cache': ['/models/whisper-tiny-eu/onnx/a.onnx', '/models/whisper-tiny-eu/config.json', `/models/${MODELO}/onnx/a.onnx`],
    'pages-euskera-v5': ['/es/', '/models/whisper-tiny-eu/decoder_00.part', `/models/${MODELO}/decoder_00.part`, '/models/d20-lauburu.glb', '/audio/eu/x.mp3', '/ort/m.wasm'],
  });
  assert.equal(await limpiaModelos(c), 4);
  assert.deepEqual([...c.C.get('transformers-cache')], [`/models/${MODELO}/onnx/a.onnx`]);
  assert.deepEqual([...c.C.get('pages-euskera-v5')], ['/es/', '/models/d20-lauburu.glb', '/audio/eu/x.mp3', '/ort/m.wasm']);
  assert.equal(await limpiaModelos(c), 0);
});

test('el modelo publicado esta entero, lleva su licencia y cabe en Cloudflare (25 MB por fichero)', () => {
  const dir = new URL(`../public/models/${MODELO}/`, import.meta.url);
  for (const f of ['config.json', 'generation_config.json', 'preprocessor_config.json', 'tokenizer.json', 'tokenizer_config.json',
    'decoder_00.part', 'decoder_01.part', 'onnx/encoder_model_quantized.onnx', 'LICENCIA.txt']) assert.ok(existsSync(new URL(f, dir)), f);
  assert.equal(readdirSync(dir).filter((f) => f.endsWith('.part')).length, 2);
  for (const f of readdirSync(dir, { recursive: true })) assert.ok(statSync(new URL(f, dir)).size < 25 * 1024 * 1024, f);
  assert.ok(!existsSync(new URL('../public/models/whisper-tiny-eu/', import.meta.url)));
});

test('el service worker no guarda otra copia del modelo', () => {
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.ok(sw.indexOf("startsWith('/models/whisper')) return") > 0);
  assert.ok(sw.indexOf("startsWith('/models/whisper')) return") < sw.indexOf('event.respondWith(networkFirst'));
});

test('el banco de audio no guarda formas que ya no ensena ninguna leccion', () => {
  const raiz = new URL('../src/content/lessons/', import.meta.url);
  let texto = '';
  for (const f of readdirSync(new URL('es/', raiz), { recursive: true })) {
    if (/^a[12].*\.md$/.test(f)) texto += readFileSync(new URL(`es/${f}`, raiz), 'utf8').toLowerCase().replaceAll("''", "'");
  }
  const banco = Object.keys(JSON.parse(readFileSync(new URL('../src/data/audio-eu.json', import.meta.url), 'utf8')));
  // «ls-…» son los audios del simulacro
  assert.deepEqual(banco.filter((k) => !k.startsWith('ls-') && !texto.includes(k)), []);
});
