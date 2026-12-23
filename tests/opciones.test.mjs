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
