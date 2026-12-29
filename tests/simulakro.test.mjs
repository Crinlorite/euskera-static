import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';

// El corrector de verdad de las redacciones del simulacro, sacado del componente.
const fuente = readFileSync(new URL('../src/components/exercises/SimulakroGenerator.svelte', import.meta.url), 'utf8');
const corrector = fuente.slice(fuente.indexOf('const ES_HINTS'), fuente.indexOf('const onPoint'));
const evalRule = runInNewContext(`${stripTypeScriptTypes(corrector)}; evalRule`);

const carpeta = new URL('../src/data/bank/', import.meta.url);
const bancos = readdirSync(carpeta).map((f) => [f, JSON.parse(readFileSync(new URL(f, carpeta), 'utf8'))]);

test('los nombres con ñ (Iruñean, Iruñera) cuentan en las redacciones, en todos los idiomas', () => {
  assert.equal(bancos.length, 22);
  for (const [f, banco] of bancos) {
    const regla = (id, n) => banco.writings.find((w) => w.id === id).checks[n].rule;
    const lugar = regla('wr-etxea', 2), postal = regla('wr-postala', 0), casos = regla('wr-aurkeztu', 3);
    // Con ñ, igual que sin ella.
    for (const x of ['Iruñean', 'Donostian']) {
      assert.ok(evalRule(lugar, `${x} bizi naiz.`), `${f}: ${x} bizi naiz`);
      assert.ok(evalRule(postal, `Kaixo! ${x} nago.`), `${f}: ${x} nago`);
    }
    for (const x of ['Iruñera', 'mendira']) assert.ok(evalRule(casos, `${x} noa amarekin.`), `${f}: ${x} noa`);
    // Y lo que no es un lugar sigue sin contar.
    assert.ok(!evalRule(lugar, 'Etxea handia da.'), f);
    assert.ok(!evalRule(postal, 'Kaixo! Ondo nago.'), f);
    assert.ok(!evalRule(casos, 'Gu lagunak gara amarekin.'), f);
  }
});

test('el lugar donde se vive cuenta también con Bilbon y Gasteizen, y con la ñ partida en dos', () => {
  for (const [f, banco] of bancos) {
    const lugar = banco.writings.find((w) => w.id === 'wr-etxea').checks[2].rule;
    for (const x of ['Bilbon bizi naiz.', 'Bizi naiz Gasteizen.', 'Zarautzen bizi gara.', 'Iruñean bizi naiz.'.normalize('NFD')]) {
      assert.ok(evalRule(lugar, x), `${f}: ${x}`);
    }
    for (const x of ['Lagunekin bizi naiz.', 'Etxea handia da.', 'Ondo bizi naiz.']) assert.ok(!evalRule(lugar, x), `${f}: ${x}`);
    // En la presentación es uno de los dos casos: junto a otro basta, y solo no cuenta por dos.
    const casos = banco.writings.find((w) => w.id === 'wr-aurkeztu').checks[3].rule;
    for (const x of ['Bilbon bizi naiz', 'Gasteizen bizi naiz', 'Lizarran bizi naiz', 'Iruñean bizi naiz']) {
      assert.ok(evalRule(casos, `${x}. Lagunarekin noa.`), `${f}: ${x}`);
      assert.ok(!evalRule(casos, `${x}.`), `${f}: solo ${x}`);
    }
  }
});

test('la postal pide algo hecho hoy: lo de cada día no vale por ello', () => {
  for (const [f, banco] of bancos) {
    const hoy = banco.writings.find((w) => w.id === 'wr-postala').checks[2].rule;
    for (const x of ['Goizetan paseatzen dugu.', 'Kafea hartzen dut.', 'Liburuak erosten ditut eta kirola egiten dut.']) assert.ok(!evalRule(hoy, x), `${f}: ${x}`);
    for (const x of ['Gaur Aquariuma ikusi dugu.', 'Arraina jan dut.', 'Opari bat erosi dut.', 'Mendian ibili naiz eta argazkiak egin ditut, eta kafea hartu dut.']) assert.ok(evalRule(hoy, x), `${f}: ${x}`);
  }
});

test('cada modelo cumple todo lo que pide su propia redacción', () => {
  for (const [f, banco] of bancos) for (const w of banco.writings) {
    const texto = w.model.replace(/<[^>]+>/g, '');
    for (const c of w.checks) assert.ok(evalRule(c.rule, texto), `${f} ${w.id}: ${c.label}`);
  }
});
