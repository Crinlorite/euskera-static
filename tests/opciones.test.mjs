import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { load } from 'js-yaml';
import { ordenOpciones, ORDEN_FIJO } from '../src/lib/opciones.ts';
import { inlineMdConHueco } from '../src/lib/inline-md.ts';

const raiz = new URL('../src/content/lessons/', import.meta.url).pathname;
const preguntas = readdirSync(raiz, { recursive: true, withFileTypes: true })
  .filter((e) => e.name.endsWith('.md'))
  .flatMap((e) => {
    const ruta = `${e.parentPath}/${e.name}`.replace(raiz, '');
    const m = readFileSync(raiz + ruta, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/);
    return (load(m[1]).exercises ?? []).filter((x) => x.type === 'multiple-choice').map((x) => ({ ruta, ...x }));
  });

test('orden: no pierde opciones, es estable y cambia al repetir', () => {
  for (const { id, options } of preguntas) {
    assert.deepEqual([...ordenOpciones(id, options.length)].sort(), options.map((_, i) => i), id);
    assert.deepEqual(ordenOpciones(id, options.length), ordenOpciones(id, options.length));
  }
  const cambian = preguntas.filter((p) => ordenOpciones(p.id, p.options.length, 0).join() !== ordenOpciones(p.id, p.options.length, 1).join());
  assert.ok(cambian.length > preguntas.length * 0.8);
});

test('la correcta queda repartida: ninguna posición pasa del 40 % en A1 ni en A2', () => {
  for (const nivel of ['a1', 'a2']) {
    const deNivel = preguntas.filter((p) => p.ruta.startsWith(`es/${nivel}/`));
    const veces = Array(Math.max(...deNivel.map((p) => p.options.length))).fill(0);
    for (const p of deNivel) veces[ordenOpciones(p.id, p.options.length).indexOf(p.answer)]++;
    assert.ok(Math.max(...veces) / deNivel.length < 0.4, `${nivel}: ${veces}`);
  }
});

test('lo que habla de su posición no se baraja', () => {
  const opcion = /\b(las|los) dos\b|\bambas\b|\bambos\b|\btodas\b|\btodos\b|\bninguna\b|\bprimeras\b/i;
  const nombra = /(primera|segunda|tercera|cuarta|última) opci|opci[oó]n(es)? [a-d1-4]\b|\bla (primera|segunda|tercera|cuarta|última),? (dice|confunde|junta|es|cambia|significa|quiere|no)\b/i;
  for (const p of preguntas.filter((x) => x.ruta.startsWith('es/'))) {
    const ojo = p.options.some((o) => /^(las dos|los dos|ambas|ambos|todas las anteriores|ninguna de)/i.test(o) && opcion.test(o)) || nombra.test(p.explanation ?? '');
    if (ojo) assert.ok(ORDEN_FIJO.has(p.id), `${p.ruta} ${p.id}: añádelo a ORDEN_FIJO o quita la referencia a la posición`);
  }
});

test('énfasis en enunciados con hueco', () => {
  assert.deepEqual(inlineMdConHueco('Con *zen*: ', ' da.'), ['Con <em>zen</em>: ', ' da.']);
  assert.deepEqual(inlineMdConHueco('*Etxera ', ' naiz* (voy)'), ['<em>Etxera </em>', '<em> naiz</em> (voy)']);
  assert.deepEqual(inlineMdConHueco('1 < 2 ', ''), ['1 &lt; 2 ', '']);
});

test('emparejar: servidor y navegador barajan igual, y las dos columnas no salen alineadas', () => {
  const fuente = readFileSync(new URL('../src/components/exercises/MatchPairs.svelte', import.meta.url), 'utf8');
  const codigo = fuente.replace(/^\s*\/\/.*$/gm, '');
  assert.ok(!/Math\.random|Date\.now/.test(codigo), 'un orden al azar no coincide entre servidor y navegador, y {@html} no se corrige al hidratar');
  const parejas = readdirSync(raiz, { recursive: true, withFileTypes: true })
    .filter((e) => e.name.endsWith('.md') && /\/es\/a[12]\//.test(`${e.parentPath}/`))
    .flatMap((e) => load(readFileSync(`${e.parentPath}/${e.name}`, 'utf8').split('\n---')[0].replace(/^---/, '')).exercises ?? [])
    .filter((x) => x.type === 'match-pairs');
  assert.ok(parejas.length > 50, `solo ${parejas.length} ejercicios`);
  let enfrente = 0, total = 0;
  for (const { id, pairs } of parejas) {
    const izq = ordenOpciones(`${id}-left`, pairs.length), der = ordenOpciones(`${id}-right`, pairs.length);
    assert.deepEqual([...izq].sort((a, b) => a - b), pairs.map((_, i) => i));
    enfrente += izq.filter((v, i) => v === der[i]).length; total += pairs.length;
  }
  assert.ok(enfrente / total < 0.25, `demasiadas parejas enfrentadas: ${enfrente} de ${total}`);
});

test('ninguna opción habla de otras por su número: al barajar señalaría a la que no es', () => {
  // Hubo una «Las opciones 1 y 3 son correctas» en A1. En los 22 idiomas: dos cifras de opción en una misma respuesta.
  for (const p of preguntas) for (const o of p.options) {
    if (ORDEN_FIJO.has(p.id)) continue;
    assert.ok(!/(^|\D)[1-4]\.?\s*(y|i|e|and|et|und|și|и|و|és|a|ak|と|和|과)\s*(la |a )?[1-4](\D|$)/i.test(String(o)), `${p.ruta} ${p.id}: ${o}`);
  }
});
