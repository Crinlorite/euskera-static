import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import * as B from '../functions/api/_lib/boletin.mjs';
import { conEnlaces } from '../src/lib/auzolan.mjs';
import { ACTIVE_LOCALES } from '../src/i18n/config.ts';
import { t } from '../src/i18n/ui.ts';

const lee = (ruta) => readFileSync(new URL(ruta, import.meta.url), 'utf8');
const TEXTOS = JSON.parse(lee('../src/data/auzolan.json'));
const SECRETO = 'solo-para-pruebas';
const HOY = Date.parse('2026-12-26T10:00:00Z');
const alta = { correo: 'ane@example.com', idioma: 'en', locale: 'ja' };

test('el alta exige un correo con forma de correo y la casilla marcada', () => {
  const v = B.validaAlta({ correo: ' Ane@Example.com ', idioma: 'en', locale: 'ja', acepto: true, ip: '1.2.3.4' });
  assert.deepEqual(v, { ok: true, ...alta });
  for (const c of ['', 'ane', 'ane@', 'ane@casa', 'a b@c.es', 'a@b..es', 'a@b.es,c@d.es', '<a@b.es>', 7, null, 'a'.repeat(120) + '@b.es']) {
    assert.equal(B.validaAlta({ correo: c, acepto: true }).code, 'correo', String(c));
  }
  for (const acepto of [undefined, false, 'true', 1]) assert.equal(B.validaAlta({ correo: 'a@b.es', acepto }).code, 'acepto');
  assert.equal(B.validaAlta({ correo: 'a@b.es', acepto: true, idioma: 'xx', locale: '../x' }).locale, 'es');
  for (const malo of [null, [], 'x']) assert.equal(B.validaAlta(malo).code, 'bad_json');
});

test('los idiomas de la web y los del alta son los mismos', () => {
  for (const l of ACTIVE_LOCALES) assert.equal(B.validaAlta({ correo: 'a@b.es', acepto: true, locale: l }).locale, l);
});

test('el enlace vale dos días largos y no se puede falsificar', async () => {
  const tk = await B.creaToken(SECRETO, alta, HOY);
  assert.match(tk, /^[\w-]+\.[\w-]+$/);
  assert.deepEqual(await B.leeToken(SECRETO, tk, HOY + 48 * 3600e3), { correo: alta.correo, idioma: 'en', texto: B.VERSION_TEXTO });
  assert.equal(await B.leeToken(SECRETO, tk, HOY + 72 * 3600e3), null);
  assert.equal(await B.leeToken('otro', tk, HOY), null);
  const otro = await B.creaToken(SECRETO, { ...alta, correo: 'otro@example.com' }, HOY);
  assert.equal(await B.leeToken(SECRETO, `${otro.split('.')[0]}.${tk.split('.')[1]}`, HOY), null);
  for (const malo of [undefined, '', '.', 'a.b', 'a.b.c', `${tk}.x`, 'x'.repeat(700)]) assert.equal(await B.leeToken(SECRETO, malo, HOY), null);
});

test('la confirmación: un envío por correo y día, sin el correo a la vista en la clave', async () => {
  const llamadas = [];
  const api = async (url, o) => { llamadas.push({ url, ...o }); return new Response('{}', { status: 200 }); };
  const cfg = { claveApi: 'k', secreto: SECRETO, api };
  assert.equal(await B.enviaConfirmacion(cfg, alta, HOY), true);
  assert.equal(await B.enviaConfirmacion(cfg, alta, HOY + 3600e3), true);
  assert.equal(await B.enviaConfirmacion(cfg, alta, HOY + 86400e3), true);
  const [a, b, c] = llamadas;
  assert.equal(a.headers['Idempotency-Key'], b.headers['Idempotency-Key']);
  assert.equal(a.body, b.body);
  assert.notEqual(a.headers['Idempotency-Key'], c.headers['Idempotency-Key']);
  assert.ok(!a.headers['Idempotency-Key'].includes('ane'));
  const m = JSON.parse(a.body);
  assert.deepEqual(m.to, ['ane@example.com']);
  assert.match(m.text, /https:\/\/auzolan\.crintech\.pro\/ja\/auzolan\/#c=[\w.-]+\n/);
  assert.match(m.subject, /^Confirm /);
  assert.equal(await B.enviaConfirmacion({ ...cfg, api: async () => new Response('{}', { status: 409 }) }, alta, HOY), true);
  assert.equal(await B.enviaConfirmacion({ ...cfg, api: async () => new Response('{}', { status: 500 }) }, alta, HOY), false);
});

test('el mismo buzón escrito de otra forma no recibe dos confirmaciones el mismo día', async () => {
  for (const [a, b] of [['a.n.e+x@gmail.com', 'ane@gmail.com'], ['ane@googlemail.com', 'ane@gmail.com'], ['ane+1@outlook.es', 'ane@outlook.es'], ['ane+1@example.com', 'ane+1@example.com'], ['a.ne@example.com', 'a.ne@example.com'], ['+x@gmail.com', '+x@gmail.com']]) assert.equal(B.buzon(a), b);
  const ll = [];
  const cfg = { claveApi: 'k', secreto: SECRETO, api: async (_, o) => { ll.push(o); return new Response('{}'); } };
  for (const correo of ['ane@gmail.com', 'a.ne+kaixo@gmail.com', 'otra@gmail.com']) await B.enviaConfirmacion(cfg, { ...alta, correo }, HOY);
  const claves = ll.map((o) => o.headers['Idempotency-Key']);
  assert.equal(claves[0], claves[1]);
  assert.notEqual(claves[0], claves[2]);
  assert.deepEqual(JSON.parse(ll[1].body).to, ['a.ne+kaixo@gmail.com'], 'se escribe al correo tal como lo dieron');
});

test('repetir la confirmación al momento no llama otra vez a Resend; después, el enlace sigue valiendo', async () => {
  const { onRequestPost } = await import('../functions/api/boletin/confirmar.ts');
  const m = new Map(); let llamadas = 0; let estado = 500;
  const antes = { fetch: globalThis.fetch, caches: globalThis.caches };
  globalThis.fetch = async () => { llamadas++; return new Response('{}', { status: estado }); };
  Object.defineProperty(globalThis, 'caches', { configurable: true, writable: true, value: { default: { match: async (k) => m.get(k)?.clone(), put: async (k, r) => { m.set(k, r); } } } });
  try {
    const env = { RESEND_API_KEY: 'k', BOLETIN_SECRET: SECRETO, BOLETIN_SEGMENTO_ES: 'a', BOLETIN_SEGMENTO_EN: 'b' };
    const token = await B.creaToken(SECRETO, alta);
    const pulsa = async () => (await onRequestPost({ env, request: new Request('https://x.test/', { method: 'POST', body: JSON.stringify({ token }) }) })).status;
    assert.equal(await pulsa(), 502, 'si la lista falla, el enlace no se gasta');
    estado = 200; llamadas = 0;
    assert.equal(await pulsa(), 201);
    const una = llamadas;
    assert.equal(await pulsa(), 201);
    assert.equal(llamadas, una);
    for (const [k, r] of m) { assert.ok(!k.includes('ane') && !k.includes(token)); assert.equal(r.headers.get('cache-control'), 'max-age=60'); }
    m.clear();
    assert.equal(await pulsa(), 201);
    assert.equal(llamadas, 2 * una);
    delete globalThis.caches.default;
    assert.equal(await pulsa(), 201, 'sin caché también se confirma');
  } finally {
    globalThis.fetch = antes.fetch;
    Object.defineProperty(globalThis, 'caches', { configurable: true, writable: true, value: antes.caches });
  }
});

test('contacto e interés no atienden si falta el antirrobots', async () => {
  for (const [f, env, cuerpo] of [
    ['feedback', { FEEDBACK_SECRET: 'x', VIGIL_BOT_URL: 'https://x.test' }, {}],
    ['interes', { JOLAS_DB: { prepare() { throw new Error('no debe contar'); } } }, { locale: 'es', origen: 'web' }],
  ]) {
    const { onRequestPost } = await import(`../functions/api/${f}.ts`);
    assert.equal((await onRequestPost({ env, request: new Request('https://x.test/', { method: 'POST', body: JSON.stringify(cuerpo) }) })).status, 503, f);
  }
});

test('el cupo diario corta en el tope y vuelve a empezar al día siguiente', async () => {
  const sql = new DatabaseSync(':memory:');
  sql.exec(lee('../schema-boletin.sql'));
  const db = { prepare: (q) => ({ bind: (...a) => ({ first: async () => sql.prepare(q).get(...a) ?? null }) }) };
  for (let i = 0; i < B.TOPE_DIARIO; i++) assert.equal(await B.apartaEnvio(db, HOY), true);
  assert.equal(await B.apartaEnvio(db, HOY), false);
  assert.equal(await B.apartaEnvio(db, HOY + 86400e3), true);
  assert.deepEqual(sql.prepare('SELECT * FROM boletin_envios').all().map((f) => ({ ...f })), [{ dia: '2026-12-26', n: B.TOPE_DIARIO }, { dia: '2026-12-27', n: 1 }]);
});

test('confirmar: alta nueva, vuelta tras una baja y cambio de idioma', async () => {
  const segmentos = { es: 'S-ES', en: 'S-EN' };
  const corre = async (estados) => {
    const ll = [];
    const api = async (url, o) => { ll.push([o.method, url.replace('https://api.resend.com', ''), o.body ? JSON.parse(o.body) : null]); return new Response('{}', { status: estados.shift() }); };
    return [await B.altaContacto({ claveApi: 'k', segmentos, api }, { correo: 'ane+x@example.com', idioma: 'en', texto: 'v1' }, HOY), ll];
  };
  const properties = { idioma: 'en', alta: '2026-12-26', texto: 'v1' };
  let [ok, ll] = await corre([404, 201]);
  assert.equal(ok, true);
  assert.deepEqual(ll[1], ['POST', '/contacts', { email: 'ane+x@example.com', unsubscribed: false, properties, segments: [{ id: 'S-EN' }] }]);
  [ok, ll] = await corre([200, 200, 404, 200]);
  assert.equal(ok, true);
  const ruta = '/contacts/ane%2Bx%40example.com';
  assert.deepEqual(ll, [['PATCH', ruta, { properties }], ['POST', `${ruta}/segments/S-EN`, null], ['DELETE', `${ruta}/segments/S-ES`, null], ['PATCH', ruta, { unsubscribed: false }]]);
  for (const e of [[500], [404, 422], [200, 500], [200, 200, 500], [200, 200, 200, 500]]) {
    const caso = String(e);
    [ok, ll] = await corre([...e]);
    assert.equal(ok, false, caso);
    // Quien se dio de baja y no completa la vuelta sigue de baja.
    if (e[0] !== 404 && e.length < 4) assert.ok(!ll.some(([, , c]) => c && 'unsubscribed' in c), caso);
  }
});

test('las funciones no leen ni la IP ni el navegador, y sin configurar no hacen nada', () => {
  for (const f of ['index', 'confirmar']) {
    const codigo = lee(`../functions/api/boletin/${f}.ts`).replace(/\/\/.*$/gm, '');
    for (const vetado of [/connecting-ip/i, /forwarded/i, /user-agent/i, /remoteip/i, /console\./]) assert.ok(!vetado.test(codigo), `${f}: ${vetado}`);
    assert.ok(codigo.indexOf('sin_configurar') < codigo.indexOf('request.json'), f);
  }
});

test('los textos están en los 22 idiomas, traducidos y sin pagos ni tiendas', () => {
  assert.deepEqual(Object.keys(TEXTOS).sort(), [...ACTIVE_LOCALES].sort());
  for (const [l, tx] of Object.entries(TEXTOS)) {
    assert.deepEqual(Object.keys(tx), Object.keys(TEXTOS.es), l);
    for (const [k, v] of Object.entries(tx)) {
      assert.ok(v.trim() === v && v.length > 1, `${l}.${k}`);
      // Solo los textos largos: los cortos coinciden de verdad en lenguas hermanas («Apuntarme»).
      if (l !== 'es' && v.length > 60) assert.notEqual(v, TEXTOS.es[k], `${l}.${k} sigue en castellano`);
      if (k !== 'privacidad') assert.ok(!/Resend|App Store|Google|Android|iOS|€|\$/.test(v), `${l}.${k}`);
    }
    assert.match(tx.acepto, /14/, l);
    const p = conEnlaces(tx.privacidad, l);
    for (const d of [`"/${l}/auzolan/"`, 'https://resend.com/legal/privacy-policy', 'https://resend.com/legal/dpa']) assert.ok(p.includes(d), `${l}: ${d}`);
    assert.ok(/30/.test(p) && /14/.test(p) && !/[{}]/.test(p), l);
    assert.ok(conEnlaces(tx.ayuda, l).includes(`"/${l}/feedback/"`), l);
  }
});

test('la política de privacidad no contradice la newsletter en ningún idioma', () => {
  for (const l of ACTIVE_LOCALES) {
    assert.match(t(l, 'priv.s1.li1'), /5/, l);
    assert.match(t(l, 'priv.s6.body'), /14/, l);
    for (const k of ['priv.s1.li1', 'priv.s4.intro', 'priv.s6.body', 'priv.s7.body']) if (l !== 'es') assert.notEqual(t(l, k), t('es', k), `${l} ${k}`);
  }
});

test('el alta sale en la web y en Android, nunca en la app de iOS', () => {
  const pagina = lee('../src/pages/[locale]/auzolan.astro');
  assert.match(pagina, /<WebOnly android>\s*<section class="novedades">[\s\S]*<Boletin [\s\S]*<\/section>\s*<\/WebOnly>/);
  assert.equal(pagina.match(/<Boletin /g).length, 1);
  const raiz = lee('../src/layouts/RootLayout.astro');
  assert.match(raiz, /\.is-native-app:not\(\.is-android-app\) \.sin-ios \{ display: none !important; \}/);
  assert.match(raiz, /addEventListener\('astro:after-swap', marcaApp\)/, 'la marca de app se pierde al navegar sin recargar');
  for (const f of ['Header.astro', 'MobileDrawer.svelte']) {
    assert.match(lee(`../src/components/layout/${f}`), /\/auzolan\/`, label: 'Auzolan', sinIos: true \}/, f);
  }
  for (const [l, tx] of Object.entries(TEXTOS)) assert.match(tx.privacidad, /\{\/A\} ?[(（][^)）]*(Android|androidos)/, l);
});

test('en la app de iPhone, ni los términos ni la privacidad nombran Google Play', () => {
  const sinSpan = (s) => s.replace(/<span class="sin-ios">.*?<\/span>/g, '');
  const terminos = lee('../src/pages/[locale]/terminos.astro');
  const textos = terminos.slice(terminos.indexOf('const TEXTOS'), terminos.indexOf('const tx ='));
  assert.match(textos, /Google Play/);
  assert.doesNotMatch(sinSpan(textos), /Google|Android/);
  const pagina = lee('../src/pages/[locale]/privacidad.astro');
  assert.match(pagina, /<li class="sin-ios" set:html=\{t\(locale, 'priv\.s4\.li4'\)\}/);
  const [, patron] = pagina.match(/replace\(\/(.+?)\/, '<span class="sin-ios">/);
  for (const l of ACTIVE_LOCALES) {
    const queda = t(l, 'priv.intro').replace(new RegExp(patron), '');
    assert.notEqual(queda, t(l, 'priv.intro'), l);
    assert.doesNotMatch(queda, /Google Play/, l);
  }
});

test('los criterios de las redacciones dicen si se cumplen, en cada idioma', () => {
  for (const l of ACTIVE_LOCALES) {
    assert.notEqual(t(l, 'sim.write.met'), t(l, 'sim.write.unmet'), l);
    assert.ok(t(l, 'sim.write.unmet') !== 'sim.write.unmet', l);
  }
});
