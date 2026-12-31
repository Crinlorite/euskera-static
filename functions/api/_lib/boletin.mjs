// Lógica de las novedades por correo de Auzolan, sin rutas ni bindings, para
// poder probarla con node --test. La usan functions/api/boletin/*.ts.
//
// Alta en dos pasos y SIN guardar nada en el primero: el correo viaja firmado
// dentro del enlace de confirmación y solo entra en la lista cuando su dueño
// pulsa «Confirmar». El único registro propio es una cifra de envíos por día.
export const IDIOMAS_BOLETIN = ['es', 'en'];
/** Versión del texto de consentimiento (claves `que`, `acepto` y `nota` de src/data/auzolan.json). */
export const VERSION_TEXTO = '2026-12-26';
/** Confirmaciones al día: Resend da 100 correos diarios y los avisos de los tickets salen del mismo cupo. */
export const TOPE_DIARIO = 50;

const SITIO = 'https://euskera.crintech.pro';
// El enlace de confirmar va por otra dirección de esta misma web: la app de Android
// se queda con los de euskera.crintech.pro, y así se confirma siempre en el navegador.
const SITIO_CONFIRMA = 'https://auzolan.crintech.pro';
const REMITE = 'Kaixo <kaixo@avisos.crintech.pro>';
const RESPONDE = 'kaixo@crintech.pro';
const RESEND = 'https://api.resend.com';
const DIA_MS = 86400000;
const LOCALES = new Set(['es', 'ca', 'gl', 'oc', 'ast', 'an', 'en', 'ar', 'fr', 'ro', 'pt-BR', 'de', 'it', 'ru', 'pl', 'zh-Hans', 'ja', 'ko', 'hu', 'bg', 'ary', 'wo']);

const cod = new TextEncoder();
const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const clave = (secreto) => crypto.subtle.importKey('raw', cod.encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const firma = async (secreto, texto) => new Uint8Array(await crypto.subtle.sign('HMAC', await clave(secreto), cod.encode(texto)));

/** Correo en minúsculas, o null si no tiene pinta de serlo. */
export function normalizaCorreo(v) {
  if (typeof v !== 'string') return null;
  const c = v.trim().toLowerCase();
  return c.length <= 120 && /^[^\s@<>"',;]+@[^\s@<>"',;.]+(\.[^\s@<>"',;.]+)+$/.test(c) ? c : null;
}

// Proveedores donde «ane+algo@…» llega al buzón de «ane@…». En los demás puede ser otra persona.
const CON_MAS = /^(gmail\.com|(outlook|hotmail|live)\.[a-z.]+|(icloud|me|mac)\.com|(proton|protonmail|pm)\.(me|com)|fastmail\.com)$/;

/**
 * El buzón al que llega un correo, para no mandarle dos confirmaciones el mismo día
 * aunque lo escriban de otra forma («ane+algo@…», puntos en Gmail). Solo sirve para
 * comparar: el correo que se envía y el que entra en la lista es el que se escribió.
 */
export function buzon(correo) {
  const corte = correo.lastIndexOf('@');
  const dominio = correo.slice(corte + 1).replace(/^googlemail\.com$/, 'gmail.com');
  let nombre = correo.slice(0, corte);
  if (CON_MAS.test(dominio)) nombre = nombre.replace(/(.)\+.*$/, '$1');
  return `${dominio === 'gmail.com' ? nombre.replace(/\./g, '') : nombre}@${dominio}`;
}

export function validaAlta(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, code: 'bad_json' };
  const correo = normalizaCorreo(body.correo);
  if (!correo) return { ok: false, code: 'correo' };
  if (body.acepto !== true) return { ok: false, code: 'acepto' };
  return {
    ok: true,
    correo,
    idioma: IDIOMAS_BOLETIN.includes(body.idioma) ? body.idioma : 'es',
    locale: LOCALES.has(body.locale) ? body.locale : 'es',
  };
}

export const diaUTC = (ahora = Date.now()) => new Date(ahora).toISOString().slice(0, 10);

/** Caduca al acabar el segundo día completo: entre 48 y 72 horas, igual para todo el día. */
export const caducidad = (ahora = Date.now()) => (Math.floor(ahora / DIA_MS) + 3) * DIA_MS;

export async function creaToken(secreto, { correo, idioma }, ahora = Date.now()) {
  const carga = b64(cod.encode(JSON.stringify([correo, idioma, caducidad(ahora), VERSION_TEXTO])));
  return `${carga}.${b64(await firma(secreto, carga))}`;
}

/** Devuelve { correo, idioma, texto } o null si la firma no cuadra o ha caducado. */
export async function leeToken(secreto, token, ahora = Date.now()) {
  if (typeof token !== 'string' || token.length > 600) return null;
  const [carga, sello, sobra] = token.split('.');
  if (!carga || !sello || sobra !== undefined) return null;
  try {
    if (!(await crypto.subtle.verify('HMAC', await clave(secreto), deB64(sello), cod.encode(carga)))) return null;
    const [correo, idioma, caduca, texto] = JSON.parse(new TextDecoder().decode(deB64(carga)));
    return ahora < caduca ? { correo, idioma, texto } : null;
  } catch {
    return null;
  }
}

const CORREOS = {
  es: {
    asunto: 'Confirma que quieres las novedades de Kaixo',
    saludo: 'Kaixo:',
    cuerpo: 'Alguien ha pedido recibir en este correo las novedades de Kaixo, el curso gratuito de euskera. Si has sido tú, confírmalo aquí:',
    boton: 'Confirmar',
    pie: 'El enlace vale dos días. Si no has sido tú, no hagas nada: no entrarás en la lista. Si te vuelve a llegar sin pedirlo, responde a este correo.',
  },
  en: {
    asunto: 'Confirm that you want Kaixo news',
    saludo: 'Kaixo,',
    cuerpo: 'Someone asked to receive news from Kaixo, the free Basque course, at this address. If it was you, confirm it here:',
    boton: 'Confirm',
    pie: "The link is valid for two days. If it wasn't you, do nothing: you won't be added to the list. If you get it again without asking, reply to this email.",
  },
};

/** Correo de confirmación. El token va en el fragmento (#), que no llega a ningún registro de servidor. */
export function correoConfirmacion({ correo, idioma, locale }, token) {
  const c = CORREOS[idioma];
  const enlace = `${SITIO_CONFIRMA}/${locale}/auzolan/#c=${token}`;
  return {
    from: REMITE,
    to: [correo],
    reply_to: RESPONDE,
    subject: c.asunto,
    text: `${c.saludo}\n\n${c.cuerpo}\n\n${enlace}\n\n${c.pie}\n\nKaixo · ${SITIO}\n`,
    html: `<!doctype html><html lang="${idioma}"><body style="margin:0;padding:24px;background:#fbf7ef;font-family:system-ui,-apple-system,sans-serif;color:#1f1a17;line-height:1.6">`
      + `<div style="max-width:520px;margin:0 auto"><p>${c.saludo}</p><p>${c.cuerpo}</p>`
      + `<p><a href="${enlace}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#c8102e;color:#fff;text-decoration:none;font-weight:600">${c.boton}</a></p>`
      + `<p style="font-size:14px;color:#5c534d">${c.pie}</p><p style="font-size:14px"><a href="${SITIO}/${locale}/" style="color:#5c534d">Kaixo</a></p></div></body></html>`,
  };
}

export const SQL_CUPO =
  'INSERT INTO boletin_envios (dia, n) VALUES (?1, 1) ' +
  'ON CONFLICT(dia) DO UPDATE SET n = n + 1 WHERE n < ?2 RETURNING n';

/** Aparta un envío del cupo del día; false si ya no quedan. */
export async function apartaEnvio(db, ahora = Date.now()) {
  return (await db.prepare(SQL_CUPO).bind(diaUTC(ahora), TOPE_DIARIO).first()) !== null;
}

const pide = (api, claveApi, metodo, ruta, cuerpo, extra = {}) => api(`${RESEND}${ruta}`, {
  method: metodo,
  headers: { Authorization: `Bearer ${claveApi}`, 'Content-Type': 'application/json', ...extra },
  ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}),
});

/**
 * Envía la confirmación. La clave de idempotencia (correo + día, cifrados con el
 * secreto) hace que pedirla muchas veces no llene el buzón de nadie: Resend
 * manda una y contesta igual a las demás, o con un 409 si cambió el idioma o la
 * forma de escribir el correo.
 */
export async function enviaConfirmacion({ claveApi, secreto, api = fetch }, alta, ahora = Date.now()) {
  const token = await creaToken(secreto, alta, ahora);
  const sello = b64(await firma(secreto, `envio|${buzon(alta.correo)}|${diaUTC(ahora)}`));
  const r = await pide(api, claveApi, 'POST', '/emails', correoConfirmacion(alta, token), { 'Idempotency-Key': `boletin/${sello}` });
  return r.ok || r.status === 409;
}

const ficha = async (secreto, token) => `${SITIO}/_boletin/hecho/${b64(await firma(secreto, `hecho|${token}`))}`;

/**
 * ¿Se acaba de confirmar este mismo enlace? Repetirlo sin parar no debe gastar las
 * llamadas a Resend. La marca dura un minuto en la caché de Cloudflare y no lleva el
 * correo; si la caché falla, se confirma otra vez y ya está.
 */
export async function recienHecho(cache, secreto, token) {
  try {
    return !!(await cache.match(await ficha(secreto, token)));
  } catch {
    return false;
  }
}

/** Se llama solo cuando el alta ha salido bien. */
export async function marcaHecho(cache, secreto, token) {
  try {
    await cache.put(await ficha(secreto, token), new Response('1', { headers: { 'Cache-Control': 'max-age=60' } }));
  } catch { /* sin caché no hay freno, pero el alta ya está hecha */ }
}

/**
 * Mete el correo confirmado en la lista de su idioma. Si ya estaba (o se había
 * dado de baja y vuelve), se actualiza y se cambia de lista si eligió otro idioma.
 * La baja se levanta lo último: si algo falla por el camino, sigue de baja.
 */
export async function altaContacto({ claveApi, segmentos, api = fetch }, { correo, idioma, texto }, ahora = Date.now()) {
  const ruta = `/contacts/${encodeURIComponent(correo)}`;
  const properties = { idioma, alta: diaUTC(ahora), texto };
  const previo = await pide(api, claveApi, 'PATCH', ruta, { properties });
  if (previo.status === 404) {
    const r = await pide(api, claveApi, 'POST', '/contacts', {
      email: correo, unsubscribed: false, properties, segments: [{ id: segmentos[idioma] }],
    });
    return r.ok;
  }
  if (!previo.ok) return false;
  const otro = idioma === 'es' ? 'en' : 'es';
  const mete = await pide(api, claveApi, 'POST', `${ruta}/segments/${segmentos[idioma]}`);
  if (!mete.ok) return false;
  const saca = await pide(api, claveApi, 'DELETE', `${ruta}/segments/${segmentos[otro]}`);
  if (!saca.ok && saca.status !== 404) return false;
  return (await pide(api, claveApi, 'PATCH', ruta, { unsubscribed: false })).ok;
}
