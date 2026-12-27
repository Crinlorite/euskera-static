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
