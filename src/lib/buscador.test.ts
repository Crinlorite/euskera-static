import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import datos from '../data/buscador-es.json' with { type: 'json' };
import { busca, distancia, enCastellano, limpia, prepara, sonido, type Datos, type Ficha } from './buscador.ts';

const f = (eu: string, ...es: string[]): Ficha => [eu, es.map((x) => [x, 0])];
const x = prepara([
  f('Zer moduz?', '¿Qué tal?'), f('Zer moduz zaude?', '¿Qué tal estás?'), f('Kaixo', 'Hola'), f('Eskerrik asko', 'Muchas gracias'),
  f('Arratsalde on', 'Buenas tardes'), f('etxea', 'la casa'), f('txakurra', 'el perro'), f('gero', 'luego, después'), f('pisua', 'el piso'),
  f('Gabon', 'Buenas noches'), f('nasa', 'el andén'), f('ura', 'agua'), f('hura', 'él / ella'),
]);
const eu = (a: Ficha[]) => a.map((c) => c[0]);

test('lo escrito como suena sale como «quizá»', () => {
  for (const [q, bien] of [['ser modus', 'Zer moduz?'], ['caicho', 'Kaixo'], ['esquerricasco', 'Eskerrik asko'],
    ['arrachaldeon', 'Arratsalde on'], ['echea', 'etxea'], ['eche', 'etxea'], ['chacurra', 'txakurra']]) {
    const r = busca(q, x);
    assert.equal(eu(r.quizas)[0], bien, q);
    assert.deepEqual(r.exactas, [], q);
  }
});

test('lo bien escrito sale como bueno, sin mayúsculas, tildes ni signos', () => {
  assert.deepEqual(eu(busca('zer moduz', x).exactas), ['Zer moduz?']);
  assert.deepEqual(busca('zer moduz', x).quizas, []);
  assert.deepEqual(eu(busca('ura', x).exactas), ['ura']);
  assert.deepEqual(eu(busca('moduz', x).dentro), ['Zer moduz?', 'Zer moduz zaude?']);
});

test('en castellano encuentra el euskera, y no propone palabras que solo se parecen', () => {
  assert.deepEqual(eu(busca('perro', x).castellano), ['txakurra']);
  assert.deepEqual(busca('perro', x).quizas, []);
  assert.deepEqual(eu(busca('casa', x).castellano), ['etxea']);
  assert.deepEqual(busca('casa', x).quizas, []);
});

test('si no está, no inventa', () => {
  for (const q of ['pizza', 'xyz', 'ordenador', 'a', '', '¿?']) {
    const r = busca(q, x);
    assert.deepEqual([r.exactas, r.quizas, r.castellano, r.dentro], [[], [], [], []], q);
  }
});

test('piezas', () => {
  assert.equal(limpia('  ¡Zér  Moduz? '), 'zer moduz');
  assert.equal(sonido('Zer moduz?'), sonido('ser modus'));
  assert.equal(distancia('abc', 'acb', 2), 1);
  assert.equal(distancia('abc', 'xyz', 1), 2);
});

test('una traducción no se parte en trozos que dirían otra cosa', () => {
  const tiene = (es: string, una: boolean, si: string[], no: string[] = []) => {
    const formas = enCastellano(es, una);
    for (const f of si) assert.ok(formas.includes(f), `${es}: falta «${f}» en ${formas}`);
    for (const f of no) assert.ok(!formas.includes(f), `${es}: sobra «${f}»`);
  };
  tiene('él/ella era/estaba', true, ['él era', 'él estaba', 'ella era', 'ella estaba'], ['él', 'era']);
  tiene('yo era/estaba/fui/estuve', true, ['yo era', 'yo fui', 'yo estuve']);
  tiene('el/la mejor', true, ['el mejor', 'la mejor'], ['el']);
  tiene('cuando llego / llegue', false, ['cuando llego', 'cuando llegue'], ['llegue']);
  tiene('él / ella lo (pasado)', true, ['él lo', 'ella lo'], ['él', 'lo']);
  tiene('este/a (cerca)', true, ['este', 'esta'], ['esta cerca']);
  tiene('La cuenta, por favor', false, ['la cuenta por favor'], ['por favor']);
  tiene('luego, después', true, ['luego', 'después']);
  tiene('finalmente / al final', true, ['finalmente', 'al final']);
  tiene('Vivo solo/a', false, ['vivo solo', 'vivo sola', 'vivo solo a']);
  tiene('profesor/a', true, ['profesor', 'profesora']);
});

test('con los datos del curso', () => {
  const y = prepara((datos as unknown as Datos).fichas);
  const cast = (q: string) => eu(busca(q, y).castellano).map(limpia);
  assert.equal(eu(busca('ser modus', y).quizas)[0], 'Zer moduz?');
  // Ejercicios que emparejan un lugar con su deporte: no son traducciones.
  assert.deepEqual(cast('futbola'), []);
  assert.deepEqual(busca('zelaia', y).exactas.flatMap((c) => c[1].map((a) => a[0])).filter((t) => /futbola/i.test(t)), []);
  assert.ok(cast('billete').includes('txartela') && cast('tarjeta').includes('txartela'));
  assert.ok(cast('pez').includes('arraina'));
  assert.ok(cast('la cuenta, por favor').includes('kontua mesedez'));
  assert.ok(cast('él').includes('hura') && !cast('él').includes('zen') && !cast('él').includes('onena'));
  assert.ok(busca('gracias', y).dentro.length > 0);
  // Tildes y artículos: lo que solo coincide sin ellos no se da por bueno.
  assert.deepEqual(cast('cuando llegue'), ['iristen naizenean']);
  assert.deepEqual(cast('cuando llegué'), ['iritsi nintzenean']);
  for (const q of ['los', 'lo', '¿está cerca?', 'No, me gusta', 'No, puedo ir', 'No. Estoy bien.', '¡No! Puedo ir.', '−25', '(-25)', '50 %']) assert.deepEqual(cast(q), [], q);
  for (const q of ['No. Estoy bien.', '¡No! Puedo ir.', '50 €', '(-25)']) assert.deepEqual(busca(q, y).quizas, [], q);
  assert.ok(cast('no me gusta').length && cast('no puedo ir').length && cast('No, gracias').length);
  for (const f of busca('cómo', y).dentro) assert.ok(f[1].some((a) => /cómo/i.test(a[0])), f[0]);
  for (const q of ['Sí, por favor', 'Tengo un hermano', 'No estoy bien', 'Me he hecho daño']) assert.ok(cast(q).length, q);
  for (const q of ['Bai, mesedez', 'Anaia bat dut', 'Ez nago ondo', 'Min hartu dut']) assert.equal(busca(q, y).exactas.length, 1, q);
  assert.deepEqual(busca('detalle propio', y).exactas, []);
  for (const q of ['¿Quedamos?', '¿La casa tiene ascensor?']) assert.ok(busca(q, y).castellano.length && busca(q, y).castellano.every((f) => f[0].includes('?')), q);
  assert.ok(busca('50 %', y).dentro.every((f) => f[1].some((a) => a[0].includes('50 %'))) && busca('50 %', y).dentro.length > 0);
  for (const q of ['Hola, ¿cómo te llamas?', '¿Para cuántas personas?', 'Tomaré un café con leche, por favor.']) assert.ok(cast(q).length, q);
  assert.ok(!y.fichas.some((f) => /burutua$/.test(f[0]) && f[1].some((a) => /,.*,/.test(a[0]))));
  assert.equal(limpia(busca('buenos dias', y).quizas[0][0]), 'egun on');
  for (const q of ['profesor/a', 'vivo solo/a', 'ella era', 'yo fui', 'man\u0303ana']) assert.ok(cast(q).length, q);
  assert.ok(cast('el mejor').includes('onena') && !cast('el mejor').includes('hobea'));
  assert.ok(!cast('la mañana').includes('bihar') && cast('mañana').includes('bihar'));
  for (const q of ['vivo solo', 'vivo sola', 'estoy mareada', 'enfermero', 'enfermera', 'una mesa, por favor', 'sí, hay']) assert.ok(cast(q).length, q);
  for (const q of ['altzariak', 'agintera', 'iragana', 'Mahai bat, mesedez', 'Bai, badago']) assert.equal(busca(q, y).exactas.length, 1, q);
  for (const q of ['Ura nahi dut', 'Etxean nago', 'Etor naiteke?']) assert.equal(busca(q, y).exactas.length, 1, q);
  assert.deepEqual(cast('futuro').filter((x) => x === 'zer egingo dut'), []);
});

test('el buscador sale sin pronunciaciones mientras las del diccionario no estén revisadas', () => {
  assert.ok(!/lib\/audio|playEu|speak/.test(readFileSync('src/components/ui/Buscador.svelte', 'utf8')));
});
