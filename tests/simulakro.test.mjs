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
    // Si hay dos modelos (aceptar y rechazar), cada uno por su cuenta y sin su rótulo.
    for (const p of w.model.split('</p>').filter((x) => x.trim())) {
      const texto = p.replace(/<strong>\w+:<\/strong>/, '').replace(/<[^>]+>/g, '');
      for (const c of w.checks) assert.ok(evalRule(c.rule, texto), `${f} ${w.id}: ${c.label} · ${texto}`);
    }
  }
});

const dicen = (id, n, si, no) => {
  for (const [f, banco] of bancos) {
    const regla = banco.writings.find((w) => w.id === id).checks[n].rule;
    for (const x of si) assert.ok(evalRule(regla, x), `${f} ${id}, debe contar: ${x}`);
    for (const x of no) assert.ok(!evalRule(regla, x), `${f} ${id}, no debe contar: ${x}`);
  }
};

test('lo hecho hoy cuenta también con naiz/gara y en plural', () => {
  dicen('wr-postala', 2,
    ['Gaur hondartzara joan gara!', 'Gaur pintxoak jan ditut.', 'Lagunak ikusi ditugu.', 'Berandu etorri naiz.', 'Museoan izan gara.',
      'Goizean mendian ibili naiz.', 'Itsasoan bainatu naiz.', 'Argazki asko atera ditut.', 'Asko gustatu zait hondartza.'],
    ['Hondartzara joaten gara.', 'Pintxoak jaten ditut.', 'Jon naiz.', 'Ni naiz.', 'Ane eta biok Donostian bizi gara.', 'Bi ditut.', 'Hondartzara joango gara.',
      'Pintxoak nahi ditut.', 'Sagarrak behar ditugu.', 'Lagunekin gara.', 'Asko gustatzen zait.']);
});

test('el futuro cuenta en plural, con zait/dizut y en negativa', () => {
  const si = ['Joango naiz.', 'Postreak ekarriko ditut.', 'Pintxoak jango ditugu.', 'Gero deituko dizut.', 'Asko gustatuko zait.', 'Ez naiz joango.', 'Ez dut postrerik ekarriko.', 'Ezin izango dut joan.'];
  const no = ['Joan naiz.', 'Joaten naiz.', 'Lagun asko ditut.', 'Diru gehiago dut.', 'Ez dut etxeko lanik.', 'Ez naiz joan.', 'Ezin dut.'];
  dicen('wr-erantzun', 1, si, no); dicen('wr-postala', 3, si, no);
});

test('lo de cada día cuenta también en plural y en negativa', () => {
  const si = ['Joaten naiz.', 'Erosketak egiten ditut.', 'Pintxoak jaten ditugu.', 'Ez dut telebista ikusten.', 'Ez naiz autobusez joaten.'];
  const no = ['Erosketak egin ditut.', 'Joan naiz.', 'Asko gustatzen zait.', 'Ez naiz joan.'];
  dicen('wr-eguna', 1, si, no); dicen('wr-postala', 1, si, no);
});

test('«nahiko» es futuro cuando es querer, no cuando es bastante', () => {
  dicen('wr-erantzun', 1,
    ['Zer nahiko duzu postrerako?', 'ZER   NAHIKO  DUZU?', 'Zein postre nahiko duzue?', 'Kafea nahiko duzu?', 'Etorri nahiko duzu?'],
    ['Diru nahiko dut.', 'Denbora nahiko dugu.', 'Baina nahiko dut.', 'Ez dut nahiko.', 'Filma bat ikusi nahiko nuke.']);
});

test('no es futuro lo ya hecho, lo que gusta ni de dónde se es', () => {
  const si = ['Eskailerak igoko ditut.', 'Etorriko al zara?', 'Berandu irtengo naiz.', 'Ez naiz aurten joango.', 'Leihoa itxiko dut.', 'Ez dut kafea hartuko.',
    'Gitarra joko dut.', 'Liburua gordeko dut.', 'Zurekin hitz egingo dut.', 'Nahiago izango dut etxean.', 'Lekua aurkituko dugu.', 'Etxean geratuko naiz.', 'Afalduko dugu.', 'Atseden hartu beharko dut.', 'Ezingo naiz joan.', 'Ez zait gustatuko.', 'Deituko dizuet.', 'Ikusiko zaitut.', 'Asko maiteko dut.', 'Kanpoan itxoingo dut.', 'Telefonoa itzaliko dut.'];
  const no = ['Eskailerak igo ditut.', 'Ez dut txokolatea gustuko.', 'Txokolatea gustuko dut.', 'Zer nahiago duzue, tarta ala fruta?', 'Bilboko naiz.', 'Hemengo naiz.', 'Ez naiz hango.', 'Herriko naiz.', 'Bi minutuko da.', 'Astia banu, joango nintzateke.', 'Gustatuko litzaidake.', 'Erosiko nuke.', 'Portuko naiz.'];
  dicen('wr-erantzun', 1, si, no); dicen('wr-postala', 3, si, no);
});

test('lo que se tiene no es algo hecho hoy', () => {
  dicen('wr-postala', 2,
    ['Eskailerak igo ditut.', 'Lagun bat egin dut.', 'Asko ikasi dugu.', 'Gutun bat idatzi dut.', 'Leihoa itxi dut.', 'Goizean irten gara.', 'Museora sartu gara.', 'Ardoa edan dugu.', 'Musika entzun dut.',
      'Argazkiak bidali ditut.', 'Opariak ekarri ditut.', 'Taberna batean bazkaldu dugu.', 'Hondartzan egon gara.', 'Geratzea erabaki dut.', 'Gaur euria egin du.', 'Amari deitu diot.', 'Eguna polita izan da.', 'Gaur telefonoa itzali dut.', 'Ordubete itxoin dut.', 'Berokia eseki dut.', 'Lagunak etorri dira.'],
    ['Bi plan ditut.', 'Hiru lagun ditut.', 'Bi hitzordu ditut.', 'Bost minutu ditut.', 'Bi berri ditut.', 'Hemen dut etxea.', 'Donostian dut autoa.', 'Apartamentu txiki dut.', 'Bizi naiz.', 'Lagunak han bizi dira.', 'Bi ordu dira.', 'Berandu da.', 'Asko dugu.', 'Herri honek bi portu ditu.', 'Bi koinatu ditut.', 'Zortzi ditut.', 'Etzi da.', 'Hondartza gertu dugu.',
      'Maialen berandu etorri du.', 'Gaur mendira joan du.', 'Asko gustatu dut.', 'Asko gustatu naiz.', 'Lan dut.']);
  // La postal del aviso: sin nada hecho hoy se queda en cuatro puntos.
  for (const [f, banco] of bancos) {
    const w = banco.writings.find((x) => x.id === 'wr-postala');
    const nota = (t) => w.checks.filter((c) => evalRule(c.rule, t)).length;
    const postal = (hoy) => `Kaixo, Jon! Donostian nago. ${hoy} Egunero igeri egiten dut. Eguraldi ona da. Bihar itzuliko naiz.`;
    assert.equal(nota(postal('Bi plan ditut.')), 4, f);
    assert.equal(nota(postal('Paella jan dugu.')), 5, f);
  }
});

test('«aurten» no es algo de cada día', () => {
  const si = ['Aurten asko joaten naiz.', 'Ez naiz aurten joaten.', 'Ez dut aurten kirolik egiten.', 'Goizean irteten gara.'];
  const no = ['Ez naiz aurten joango.', 'Ez dut aurten autorik.', 'Aurten dut azterketa.', 'Ez naiz lagun baten etxean.', 'Goizean irten gara.'];
  dicen('wr-eguna', 1, si, no); dicen('wr-postala', 1, si, no);
});

test('cuándo y con quién no son un lugar', () => {
  dicen('wr-etxea', 2, ['Irunen bizi naiz.', 'Hemen, Bilbon bizi naiz.', 'Orain Bilbon bizi naiz.'], ['Orain bizi naiz amarekin.', 'Lehen bizi nintzen.', 'Gaur egun bizi naiz.']);
  dicen('wr-aurkeztu', 3, ['Orain Bilbon bizi naiz amarekin.'], ['Orain bizi naiz amarekin.']);
  dicen('wr-postala', 0, ['Bilbon nago.', 'Kaixo! Hondartzan gaude.', 'Berlinen nago.', 'Helsinkin nago.', 'Iruñean nago.'], ['Lagunekin nago.', 'Anarekin nago.', 'Orain nago ondo.', 'Ondo nago.']);
});
