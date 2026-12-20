import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROPINAS, TAMANO, TEXTOS, appCobra, ofertasValidas, mensajeDe } from '../src/lib/propinas.mjs';
import { LOCALES_ACTIVOS } from '../src/lib/mas-apps.mjs';

const CLAVES = ['titulo', 'texto', 'pequena', 'mediana', 'grande', 'gracias', 'pendiente', 'fallo', 'privacidad'];

test('propinas: textos completos en los 22 idiomas', () => {
  assert.equal(LOCALES_ACTIVOS.length, 22);
  for (const loc of LOCALES_ACTIVOS) {
    const t = TEXTOS[loc];
    assert.ok(t, `faltan textos en ${loc}`);
    for (const c of CLAVES) assert.ok(t[c]?.trim(), `${loc}.${c} vacío`);
    assert.ok(t.privacidad.startsWith('<strong>') && t.privacidad.includes('</strong>'), `${loc}: privacidad sin negrita`);
  }
  assert.deepEqual(Object.keys(TEXTOS).sort(), [...LOCALES_ACTIVOS].sort());
});

test('propinas: sin importes escritos (el precio lo pone la tienda) y sin «donación»', () => {
  for (const [loc, t] of Object.entries(TEXTOS)) {
    const todo = Object.values(t).join(' ');
    assert.doesNotMatch(todo, /\d+[.,]\d{2}|€|\$/, `${loc}: importe escrito`);
    assert.doesNotMatch(todo, /donaci|donation|donativ|spende|don\b/i, `${loc}: habla de donación`);
  }
});

test('propinas: tres productos con su tamaño', () => {
  assert.deepEqual(PROPINAS, ['kaixo_tip_small', 'kaixo_tip_medium', 'kaixo_tip_large']);
  for (const id of PROPINAS) assert.ok(['pequena', 'mediana', 'grande'].includes(TAMANO[id]));
});

test('propinas: solo con una app que sabe cobrar', () => {
  assert.equal(appCobra(undefined), false);
  assert.equal(appCobra({ platform: 'ios' }), false, 'app sin actualizar');
  assert.equal(appCobra({ platform: 'ios', tips: true }), false, 'sin funciones');
  assert.equal(appCobra({ platform: 'android', tips: true, loadTips() {}, buyTip() {} }), true);
});

test('propinas: ofertas de la tienda saneadas y en orden', () => {
  assert.deepEqual(ofertasValidas(null), []);
  assert.deepEqual(ofertasValidas([
    { id: 'kaixo_tip_large', price: '9,99 €' },
    { id: 'otra', price: '1 €' },
    { id: 'kaixo_tip_small', price: ' 1,99 € ' },
    { id: 'kaixo_tip_small', price: '5 €' },
    { id: 'kaixo_tip_medium', price: '' },
    { id: 'kaixo_tip_medium' },
  ]), [{ id: 'kaixo_tip_small', precio: '1,99 €' }, { id: 'kaixo_tip_large', precio: '9,99 €' }]);
});

test('propinas: mensajes del resultado', () => {
  assert.equal(mensajeDe('thanks'), 'gracias');
  assert.equal(mensajeDe('pending'), 'pendiente');
  assert.equal(mensajeDe('failed'), 'fallo');
  assert.equal(mensajeDe('cancelled'), null, 'cancelar no dice nada');
  assert.equal(mensajeDe('raro'), null);
});

test('propinas: el bloque nace oculto (falla en cerrado)', () => {
  const src = readFileSync(new URL('../src/components/platform/ApoyaKaixo.astro', import.meta.url), 'utf8');
  assert.match(src, /<section class="apoya" data-apoya-kaixo hidden/);
  assert.match(src, /bloque\.hidden = validas\.length !== 3/);
});
