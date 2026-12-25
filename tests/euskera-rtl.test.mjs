import { test } from 'node:test';
import assert from 'node:assert/strict';
import { euskeraEnBloques, euskeraEnLinea, partesDelHueco } from '../src/lib/euskera-rtl.ts';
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
