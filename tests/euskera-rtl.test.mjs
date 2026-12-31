import { test } from 'node:test';
import assert from 'node:assert/strict';
import { euskeraEnBloques, euskeraEnLinea, euskeraEnTexto, partesDelHueco } from '../src/lib/euskera-rtl.ts';
import { inlineMd, inlineMdConHueco } from '../src/lib/inline-md.ts';

const b = (s) => `<bdi dir="ltr">${s}</bdi>`;

test('una frase entera en euskera va en su propia direccion', () => {
  assert.equal(euskeraEnLinea('Zenbat balio du?'), b('Zenbat balio du?'));
  assert.equal(euskeraEnLinea('<em>…tzen</em> <strong>nintzen</strong>'), b('<em>…tzen</em> <strong>nintzen</strong>'));
  assert.equal(euskeraEnLinea(' Kaixo! '), ` ${b('Kaixo!')} `);
});

test('dentro de una frase en arabe solo se aisla el euskera', () => {
  assert.equal(euskeraEnLinea('كم عدد إخوتك؟ (Zenbat senide?)'), `كم عدد إخوتك؟ (${b('Zenbat senide?')})`);
  assert.equal(euskeraEnLinea('قل &quot;Nor da?&quot; الآن'), `قل &quot;${b('Nor da?')}&quot; الآن`);
  assert.equal(euskeraEnLinea('مثل <em>joan</em> <strong>nintzen</strong> هنا'), `مثل ${b('<em>joan</em> <strong>nintzen</strong>')} هنا`);
  assert.equal(euskeraEnLinea('نص بالعربية فقط'), 'نص بالعربية فقط');
  assert.equal(euskeraEnLinea('1 → 2'), '1 → 2');
});

test('por bloques: tablas y listas no se rompen y no se pierde texto', () => {
  const html = '<table><tr><td>Nora?</td><td>إلى أين؟</td></tr></table>\n<ul><li>Bai\n<ul><li><em>Ez!</em></li></ul></li></ul>';
  const r = euskeraEnBloques(html);
  assert.equal(r, `<table><tr><td>${b('Nora?')}</td><td>إلى أين؟</td></tr></table>\n<ul><li>${b('Bai')}\n<ul><li>${b('<em>Ez!</em>')}</li></ul></li></ul>`);
  assert.equal(r.replace(/<\/?bdi[^>]*>/g, ''), html);
});

test('el hueco queda dentro de la frase en euskera', () => {
  assert.deepEqual(partesDelHueco('أكمل: Etorri ', ' zenean. (عندما)'), ['أكمل: ', 'Etorri ', ' zenean.', ' (عندما)']);
  assert.deepEqual(partesDelHueco('Ni ', ' naiz.'), ['', 'Ni ', ' naiz.', '']);
  const [x, y] = inlineMdConHueco('قل *Etxera ', ' naiz* الآن');
  assert.deepEqual(partesDelHueco(x, y), ['قل ', '<em>Etxera </em>', '<em> naiz</em>', ' الآن']);
});

test('en los demas idiomas no cambia nada', () => {
  assert.equal(inlineMd('*Nor da?* quién es'), '<em>Nor da?</em> quién es');
  assert.equal(inlineMd('Nor da?', true), b('Nor da?'));
});

test('los sufijos y prefijos conservan el guion en su lado', () => {
  assert.equal(euskeraEnLinea('هوايات مع -tzea'), `هوايات مع ${b('-tzea')}`);
  assert.equal(euskeraEnLinea('Zaletasunak — هوايات مع -tzea'), `Zaletasunak — هوايات مع ${b('-tzea')}`);
  assert.equal(euskeraEnLinea('القاعدة: -t(z)ea'), `القاعدة: ${b('-t(z)ea')}`);
  assert.equal(euskeraEnLinea('المكان -(e)an، ثم'), `المكان ${b('-(e)an')}، ثم`);
  assert.equal(euskeraEnLinea('المستقبل (-ko / -go)'), `المستقبل (${b('-ko / -go')})`);
  assert.equal(euskeraEnLinea('بدون ba- هنا'), `بدون ${b('ba-')} هنا`);
  assert.equal(euskeraEnLinea('مع -<strong>ero</strong> هنا'), `مع ${b('-<strong>ero</strong>')} هنا`);
  assert.equal(euskeraEnLinea('الساعة 8-etan'), `الساعة ${b('8-etan')}`);
  assert.equal(euskeraEnLinea('مع <em>-tzea</em>'), `مع <em>${b('-tzea')}</em>`);
  assert.equal(euskeraEnLinea('المعتاد = -tzen/-ten + المساعد'), `المعتاد = ${b('-tzen/-ten')} + المساعد`);
  assert.equal(euskeraEnLinea('إذا = (ea) -n.'), `إذا = ${b('(ea) -n')}.`);
  assert.equal(euskeraEnLinea('أين: …-n nago هنا'), `أين: ${b('…-n nago')} هنا`);
  assert.equal(euskeraEnLinea('هل -ko da?'), `هل ${b('-ko da?')}`);
});

test('el guion que une una palabra arabe con el euskera no se separa', () => {
  assert.equal(euskeraEnLinea('الساعة-ak'), 'الساعة-ak');
  assert.equal(euskeraEnLinea('مثل و-an هنا'), `مثل و${b('-an')} هنا`);
  assert.equal(euskeraEnLinea('الـ-n هنا'), `الـ${b('-n')} هنا`);
  assert.equal(euskeraEnLinea('درس A2 (kafea) هنا'), 'درس A2 (kafea) هنا');
  assert.equal(euskeraEnLinea('من 10-12 هنا abc'), 'من 10-12 هنا abc');
});

test('en el titulo de la pestana, con signos en vez de etiquetas', () => {
  assert.equal(euskeraEnTexto('هوايات مع -tzea · الباسكية'), 'هوايات مع \u2066-tzea\u2069 · الباسكية');
  assert.equal(euskeraEnTexto('الباسكية'), 'الباسكية');
});

test('se aisla el tramo entero: las palabras no cambian de orden', () => {
  const formula = 'eros(i) + <strong>-tera</strong> → erostera';
  assert.equal(euskeraEnLinea(`القاعدة: ${formula}`), `القاعدة: eros(i) + <strong>${b('-tera')}</strong> → erostera`);
  assert.equal(euskeraEnLinea('التفضيل: -ago, baino...-ago (handiagoa da)'), `التفضيل: ${b('-ago, baino...-ago (handiagoa da)')}`);
  assert.equal(euskeraEnLinea('كلاحقة)، zeren...bait- (أدبي)'), `كلاحقة)، ${b('zeren...bait-')} (أدبي)`);
  assert.equal(euskeraEnLinea('Igandea: 11:00etan mendi-martxa. لا'), 'Igandea: 11:00etan mendi-martxa. لا');
  assert.equal(euskeraEnLinea('مع -ko (joango، etorriko) هنا'), `مع ${b('-ko (joango، etorriko)')} هنا`);
  assert.equal(euskeraEnLinea('شيء (ikusi dut، jan dugu…)'), `شيء (ikusi dut، ${b('jan dugu…')})`);
  assert.equal(euskeraEnLinea('مع Zer duzu?, -tzeko asmoa'), `مع ${b('Zer duzu?, -tzeko asmoa')}`);
  assert.equal(euskeraEnLinea('NORA: \u200f-ra (هنا'), `NORA: \u200f${b('-ra')} (هنا`);
  assert.equal(euskeraEnLinea('هذه <em>-tzea + صفة + da</em> هنا'), `هذه <em>${b('-tzea + صفة + da')}</em> هنا`);
  assert.equal(euskeraEnLinea('أين المحطة؟ = non dago tren-___?'), `أين المحطة؟ = ${b('non dago tren-___?')}`);
  assert.equal(euskeraEnLinea('مع -ko (joango هنا)'), `مع ${b('-ko')} (joango هنا)`);
});

test('no se pierde ni se repite nada del texto', () => {
  for (const x of ['مع (a) b) -c( d(e)f- &quot;-g&quot; ... 1-2 3-etan ?!', '-(r)en + <em>-a</em>-<strong>b</strong>… (هنا', '(((', ')-a)', '<br>-ko<br>ba-ه']) {
    assert.equal(euskeraEnLinea(`ه ${x}`).replace(/<\/?bdi[^>]*>/g, ''), `ه ${x}`);
  }
});

test('con cualquier texto acaba, y no pierde ni repite nada', () => {
  assert.equal(euskeraEnLinea('المستوى (A1) - الدرس'), 'المستوى (A1) - الدرس');
  const trozos = ['(', ')', '-', ' ', ' ', 'a', 'ko', 'A1', '1', '…', '...', '?', 'و', 'درس', '،', '___', '&quot;', '<em>-a</em>', '<strong>b ه</strong>', '/', '+'];
  let n = 7;
  const azar = (max) => { n = (n * 16807) % 2147483647; return n % max; };
  for (let i = 0; i < 20000; i++) {
    const x = Array.from({ length: 1 + azar(12) }, () => trozos[azar(trozos.length)]).join('');
    assert.equal(euskeraEnLinea(x).replace(/<\/?bdi[^>]*>/g, ''), x);
  }
});

test('funciona en navegadores sin Array.prototype.at', () => {
  const at = Array.prototype.at;
  delete Array.prototype.at;
  try { assert.equal(euskeraEnLinea('مع <em>izan</em> و <em>-tzea</em>'), `مع <em>izan</em> و <em>${b('-tzea')}</em>`); }
  finally { Object.defineProperty(Array.prototype, 'at', { value: at, writable: true, configurable: true, enumerable: false }); }
});
