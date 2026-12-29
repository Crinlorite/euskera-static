import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { MODELO, Oreja, comoSuena, entendidas, limpiaModelos, palabras, parecido, reconocido, veredicto } from '../src/lib/gimnasio.mjs';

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

/** Escena a 16 kHz: [segundos, volumen]… de «voz» (tono), sobre un ruido de fondo. */
function escucha(frase, tramos, { ruido = 0.0008, hz = 16000 } = {}) {
  const o = new Oreja(frase, hz);
  let s = 7, t = 0;
  const azar = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (const [dur, vol] of tramos) {
    const n = Math.round(dur * hz);
    for (let i = 0; i < n; i += 128) {
      const c = Float32Array.from({ length: 128 }, (_, k) => vol * Math.sin((i + k) / 9) + ruido * azar());
      const r = o.oye(c);
      t += 128 / hz;
      if (r) return { r, t, o };
    }
  }
  return { r: null, t, o };
}
const FRASE = 'etxera noa orain'; // ~1,1 s

test('corta sola algo mas de un segundo despues de hablar', () => {
  const { r, t } = escucha(FRASE, [[0.8, 0], [1.1, 0.2], [6, 0]]);
  assert.equal(r, 'fin');
  assert.ok(t - 1.9 > 1.1 && t - 1.9 < 1.6, `espera ${t - 1.9}`);
});

test('no corta a quien duda un segundo y medio a mitad de frase', () => {
  const { r, t } = escucha(FRASE, [[0.8, 0], [0.5, 0.2], [1.5, 0], [0.6, 0.2], [6, 0]]);
  assert.equal(r, 'fin');
  assert.ok(t > 3.4 + 1.1, `ha cortado en ${t}`);
});

test('el umbral es relativo: microfono flojo, calle y ruido que sube', () => {
  assert.equal(escucha(FRASE, [[0.8, 0], [1.1, 0.012], [6, 0]], { ruido: 0.0004 }).r, 'fin');
  const calle = escucha(FRASE, [[0.8, 0], [1.1, 0.2], [6, 0]], { ruido: 0.04 });
  assert.equal(calle.r, 'fin');
  assert.ok(calle.t < 3.8);
});

test('si no oye nada, para a los 6 segundos y dice que no ha habido voz', () => {
  for (const ruido of [0, 0.0008, 0.03]) {
    const { r, t, o } = escucha(FRASE, [[20, 0]], { ruido });
    assert.equal(r, 'nada');
    assert.ok(Math.abs(t - 6) < 0.1);
    assert.equal(o.voz, false);
  }
  // un golpe en la mesa no es voz
  assert.equal(escucha(FRASE, [[1, 0], [0.05, 0.6], [20, 0]]).r, 'nada');
});

test('lo inventado sin hablar no se parece a la frase; lo dicho de verdad, si', () => {
  for (const [frase, oido] of [
    ['ane dago?', 'Ez dut, eta hiru.'], ['ane dago?', 'Ez dut.'],
    ['ane dago?', 'Ez dut, eta ez dut, eta ez dut, eta ez dut'],
    ['hurrengo geltokia', 'Ez dut, eta hiru hiru.'], ['hurrengo geltokia', ''],
  ]) assert.equal(parecido(frase, oido), false, oido);
  for (const [frase, oido] of [
    ['garrantzitsua da', 'Garrantzitsu ahala.'], ['komeni zaizu', 'Komeniz.'],
    ['kobratuko al didazu?', 'Kubratuko aldi gazu!'], ['ane dago?', 'Ane dago.'],
  ]) assert.equal(parecido(frase, oido), true, oido);
});

test('un invento que acierta una palabra por casualidad no cuenta', () => {
  for (const oido of ['Ez dut, eta hiru.', 'Ez dut, eta hiru hiru hiru.', 'Ez dut, eta hiru hainbat esan.']) {
    assert.deepEqual(reconocido('egin ohi dut', oido), { ok: [false, false, false], oido: '' });
  }
  assert.deepEqual(reconocido('ane dago?', 'Ez dut, eta hiru.'), { ok: [false, false], oido: '' });
});

test('media frase, una frase casi bien y una bien dicha si cuentan', () => {
  assert.deepEqual(reconocido('gaur goizean', 'Gaur'), { ok: [true, false], oido: 'Gaur' });
  assert.deepEqual(reconocido('joaten ari naiz', 'Joaten ari da.'), { ok: [true, true, false], oido: 'Joaten ari da.' });
  assert.deepEqual(reconocido('egin ohi dut', 'Egin ohi dut.'), { ok: [true, true, true], oido: 'Egin ohi dut.' });
  assert.deepEqual(reconocido('garrantzitsua da', 'Garrantzitsu ahala.'), { ok: [false, false], oido: 'Garrantzitsu ahala.' });
});

test('el gimnasio pasa lo oido por el filtro de inventos', () => {
  const gym = readFileSync(new URL('../src/components/exercises/MintzamenaGym.svelte', import.meta.url), 'utf8');
  assert.match(gym, /= reconocido\(target, /);
});

test('tiene un tope si el ruido no baja nunca', () => {
  const { r, t, o } = escucha(FRASE, [[0.8, 0], [60, 0.2]]);
  assert.ok(['tope', 'fin'].includes(r));
  assert.ok(t <= 0.8 + o.tope + 0.1);
});

test('avisa una sola vez y funciona a 44,1 y 48 kHz', () => {
  for (const hz of [44100, 48000]) assert.equal(escucha(FRASE, [[0.8, 0], [1.1, 0.2], [6, 0]], { hz }).r, 'fin');
  const { o } = escucha(FRASE, [[0.8, 0], [1.1, 0.2], [6, 0]]);
  assert.equal(o.oye(new Float32Array(48000)), null);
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

test('al activarse, el service worker borra sus caches viejas pero no el modelo de voz', async () => {
  // Si lo borra a mitad de «Preparar», el motor no encuentra el modelo y sale un error;
  // y con cada sw.js nuevo habria que volver a bajar los 40 MB.
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  const version = /CACHE_VERSION = '([^']+)'/.exec(sw)[1];
  const nombres = new Set(['transformers-cache', 'pages-euskera-v1', 'static-euskera-v1', `pages-${version}`]);
  const oyentes = {};
  const self = { addEventListener: (n, f) => { oyentes[n] = f; }, skipWaiting() {}, clients: { claim: async () => {} }, location: { origin: 'https://x' } };
  const caches = { keys: async () => [...nombres], delete: async (n) => nombres.delete(n) };
  new Function('self', 'caches', sw)(self, caches);
  let espera;
  oyentes.activate({ waitUntil: (p) => { espera = p; } });
  await espera;
  assert.deepEqual([...nombres], ['transformers-cache', `pages-${version}`]);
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

test('las cabeceras de la web dejan usar el microfono a la propia pagina', () => {
  // Con microphone=() Chrome, Edge y la app de Android lo niegan sin preguntar.
  const h = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
  assert.match(h, /Permissions-Policy:.*microphone=\(self\)/);
});

test('«ere» y «erre» son palabras distintas, también si llegan partidas', () => {
  assert.deepEqual(entendidas('hala ere', 'Hala erre.'), [true, false]);
  assert.deepEqual(entendidas('erre ohi nuen', 'Ere ohi nuen.'), [false, true, true]);
  assert.ok(todo('erre ohi nuen', 'Erre ohi nuen.'));
  assert.ok(todo('hurrengora arte!', 'Hur rengora arte.'));
  // Las demás letras repetidas siguen sin contar.
  assert.ok(todo('ile kizkurra', 'Ille kizzkurra.'));
});
