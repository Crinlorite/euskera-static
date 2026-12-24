/**
 * Corrección del gimnasio de pronunciación: qué palabras de la frase OBJETIVO se
 * han entendido en lo que oyó el reconocedor.
 *
 * Palabra por palabra, EN ORDEN y por CÓMO SUENA. Antes bastaba con que una
 * palabra contuviera a la otra, y «etxetik» pasaba por «etxe» o «etxera»: se daba
 * por buena una de cada tres palabras mal acabadas, y en euskera el final es media
 * gramática.
 *
 * El reconocedor también falla con gente que habla bien, así que una palabra sin
 * reconocer NO es una palabra mal dicha: los textos dicen «no te he entendido
 * bien». No puntúa el examen.
 */

/** Carpeta del modelo en /models. Al cambiar de modelo, carpeta NUEVA: el navegador lo guarda por dirección. */
export const MODELO = 'whisper-tiny-eu-2';

/**
 * Borra de las cachés del navegador los modelos anteriores (unos 40 MB cada uno) y
 * las copias repetidas del actual. Antes se guardaba dos veces: la del motor
 * (`transformers-cache`, la única que se usa) y otra del service worker.
 */
export async function limpiaModelos(caches, actual = MODELO) {
  let borrados = 0;
  for (const nombre of await caches.keys()) {
    const cache = await caches.open(nombre);
    for (const req of await cache.keys()) {
      const m = /\/models\/(whisper[^/]*)\//.exec(req.url);
      if (!m || (m[1] === actual && nombre === 'transformers-cache')) continue;
      if (await cache.delete(req)) borrados++;
    }
  }
  return borrados;
}

/**
 * ¿Hay voz en la grabación (16 kHz)? Con silencio el reconocedor se inventa frases
 * larguísimas («eta hiru, eta hiru…») y tiene al alumno esperando para nada. Mira el
 * tramo de 30 ms más fuerte: el ruido de un cuarto queda muy por debajo.
 */
export function hayVoz(muestras, minimo = 0.008) {
  const n = 480;
  for (let i = 0; i + n <= muestras.length; i += n) {
    let s = 0;
    for (let k = i; k < i + n; k++) s += muestras[k] * muestras[k];
    if (Math.sqrt(s / n) >= minimo) return true;
  }
  return false;
}

/** Minúsculas, sin tildes ni signos; el guion no separa («aitona-amonak» es una). */
export function palabras(texto) {
  return String(texto ?? '')
    .normalize('NFD').toLowerCase().split(/\s+/)
    .map((w) => w.replace(/[^a-z0-9ñ]/g, ''))
    .filter(Boolean);
}

/**
 * La palabra como suena, para no castigar la ortografía del reconocedor: la h es
 * muda, z suena como s, tz como ts, b como v, «ll» como «il»…
 */
export function comoSuena(w) {
  return w
    .replace(/tx/g, 'C').replace(/tz|ts/g, 'T')
    .replace(/h/g, '').replace(/z/g, 's').replace(/v/g, 'b')
    .replace(/qu/g, 'k').replace(/c/g, 'k').replace(/ll/g, 'il').replace(/y/g, 'i')
    .replace(/(.)\1+/g, '$1');
}

/**
 * Una casilla por palabra de `objetivo`: true si se ha entendido. Busca el reparto
 * en orden que más palabras acierta. Admite que el reconocedor parta una palabra en
 * dos o tres («wi fi a» = «wifia») o junte dos («egunon» = «egun on»).
 */
export function entendidas(objetivo, oido) {
  const a = palabras(objetivo).map(comoSuena);
  const b = palabras(oido).map(comoSuena);
  const n = a.length, m = b.length;
  // mejor[i][j] = [palabras acertadas desde aquí, cuántas de a, cuántas de b]
  const mejor = Array.from({ length: n + 1 }, () => Array.from({ length: m + 1 }, () => [0, 0, 0]));
  const junta = (l, i, k) => l.slice(i, i + k).join('').replace(/(.)\1+/g, '$1');
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      let r = [mejor[i + 1][j][0], 1, 0];
      if (mejor[i][j + 1][0] > r[0]) r = [mejor[i][j + 1][0], 0, 1];
      for (const [x, y] of [[1, 1], [1, 2], [1, 3], [2, 1]]) {
        if (i + x > n || j + y > m || junta(a, i, x) !== junta(b, j, y)) continue;
        const v = x + mejor[i + x][j + y][0];
        if (v > r[0]) r = [v, x, y];
      }
      mejor[i][j] = r;
    }
  }
  const ok = new Array(n).fill(false);
  for (let i = 0, j = 0; i < n && j < m;) {
    const [v, x, y] = mejor[i][j];
    if (x && y) for (let k = 0; k < x; k++) ok[i + k] = true;
    if (!v) break;
    i += x; j += y;
  }
  return ok;
}

/** 'all' | 'most' | 'some' | 'none': la clave del mensaje (`gym.v.*`). */
export function veredicto(ok) {
  const n = ok.filter(Boolean).length;
  if (!ok.length || !n) return 'none';
  if (n === ok.length) return 'all';
  return n >= Math.ceil(ok.length * 0.6) ? 'most' : 'some';
}
