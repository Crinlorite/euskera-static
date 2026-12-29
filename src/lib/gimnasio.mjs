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

/** Segundos que se tarda en decir la frase sin prisa: unas 13 letras por segundo. */
export function duracionEsperada(frase) {
  return Math.max(0.5, palabras(frase).join('').length / 13);
}

/**
 * Decide cuándo cortar la grabación, solo con el volumen de lo que va entrando.
 *
 * - El umbral es RELATIVO al ruido de fondo del momento (tele, calle, micrófono
 *   flojo): lo que más bajo ha sonado en los últimos segundos. Si el ruido sube y se
 *   queda, el umbral sube con él.
 * - Corta tras una pausa. Un alumno va despacio y duda entre palabra y palabra, así
 *   que la pausa es más larga mientras le falte frase por decir, y en frases largas.
 *   Medido el 24-dic-2026 con 200 frases: si alguien se para 1 s a mitad, lo corta
 *   en 7; y al acabar espera 1,3 s (con 1,1 s cortaba a 61).
 * - Si no oye voz en 6 s, para. Y hay un tope, por si el ruido no baja nunca.
 *
 * Uso: `oye(trozo)` con cada trozo de audio; devuelve null mientras escucha, o
 * 'fin' | 'nada' | 'tope' una sola vez.
 */
export class Oreja {
  constructor(frase, hz) {
    this.n = Math.round(hz * 0.03);             // tramos de 30 ms
    this.suma = 0; this.k = 0; this.tramos = 0;
    this.esperada = duracionEsperada(frase);
    this.pausaLarga = Math.min(2.8, 2.2 + 0.1 * Math.max(0, palabras(frase).length - 3));
    this.pausaCorta = Math.min(1.7, 1.3 + 0.08 * Math.max(0, palabras(frase).length - 3));
    this.tope = 4 + 3 * this.esperada;           // desde que empieza a hablar
    this.ultimos = [];                           // volumen de los últimos 3 s
    this.racha = 0;
    this.empezo = 0; this.ultimaVoz = 0; this.hablado = 0;
    /** ¿Ha oído voz? Lo mira también quien pulsa «Parar». */
    this.voz = false;
    /** 0-1, para el medidor. */
    this.nivel = 0;
    this.acabado = null;
  }

  oye(trozo) {
    if (this.acabado) return null;
    for (let i = 0; i < trozo.length; i++) {
      this.suma += trozo[i] * trozo[i];
      if (++this.k < this.n) continue;
      const v = Math.sqrt(this.suma / this.n);
      this.suma = 0; this.k = 0;
      this.acabado = this.tramo(v);
      if (this.acabado) return this.acabado;
    }
    return null;
  }

  tramo(v) {
    const t = ++this.tramos * 0.03;
    this.ultimos.push(v);
    if (this.ultimos.length > 100) this.ultimos.shift();
    // Ruido de fondo: el décimo más bajo de los últimos 3 s.
    const orden = [...this.ultimos].sort((a, b) => a - b);
    const ruido = orden[Math.floor(orden.length * 0.1)];
    const pico = orden[orden.length - 1];
    // Por encima del ruido y, además, no muy por debajo de lo más fuerte que ha sonado:
    // la tele del cuarto de al lado también es voz, pero suena más floja que el alumno.
    const umbral = Math.max(0.003, ruido * 3, this.voz ? Math.max(pico, this.fuerte ?? 0) * 0.12 : 0);
    this.nivel = Math.min(1, Math.max(0, v - ruido) / Math.max(0.05, (this.fuerte ?? pico) * 0.8));
    if (v >= umbral) {
      this.racha++;
      // Un golpe o un clic no es voz: hacen falta unos 120 ms seguidos.
      if (this.racha >= 4) {
        if (!this.voz) { this.voz = true; this.empezo = t - 0.12; }
        // Lo hablado incluye los huecos cortos (consonantes flojas), no las pausas.
        this.hablado += Math.min(t - (this.ultimaVoz || this.empezo), t - this.ultimaVoz > 0.3 ? 0.12 : 0.3);
        this.ultimaVoz = t;
        this.fuerte = Math.max(v, (this.fuerte ?? 0) * 0.995);
      }
    } else this.racha = 0;
    if (!this.voz) return t >= 6 ? 'nada' : null;
    const pausa = this.hablado < this.esperada * 0.7 ? this.pausaLarga : this.pausaCorta;
    if (t - this.ultimaVoz >= pausa) return 'fin';
    return t - this.empezo >= this.tope ? 'tope' : null;
  }
}

/** Minúsculas, sin tildes ni signos; el guion no separa («aitona-amonak» es una). */
export function palabras(texto) {
  return String(texto ?? '')
    .normalize('NFD').toLowerCase().split(/\s+/)
    .map((w) => w.replace(/[^a-z0-9ñ]/g, ''))
    .filter(Boolean);
}

const una = (s) => s.replace(/r{2,}/g, 'R').replace(/(.)\1+/g, '$1');

/**
 * La palabra como suena, para no castigar la ortografía del reconocedor: la h es
 * muda, z suena como s, tz como ts, b como v, «ll» como «il»… Las letras repetidas son
 * una, menos la rr: «ere» y «erre» son palabras distintas.
 */
export function comoSuena(w) {
  return una(w
    .replace(/tx/g, 'C').replace(/tz|ts/g, 'T')
    .replace(/h/g, '').replace(/z/g, 's').replace(/v/g, 'b')
    .replace(/qu/g, 'k').replace(/c/g, 'k').replace(/ll/g, 'il').replace(/y/g, 'i'));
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
  const junta = (l, i, k) => una(l.slice(i, i + k).join(''));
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

/**
 * ¿Se parece lo oído a la frase, letra a letra? Cuando nadie habla, el reconocedor se
 * inventa algo («Ez dut, eta hiru»), y eso no se parece en nada. Lo dicho de verdad, aunque
 * no acierte ninguna palabra, sí: «garrantzitsua da» → «Garrantzitsu ahala».
 * Medido el 25-dic-2026: calla 522 de 530 inventos y ninguna de las 200 frases
 * bien dichas.
 */
export function parecido(objetivo, oido) {
  const a = palabras(objetivo).join(''), b = palabras(oido).join('');
  let fila = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const otra = [i];
    for (let j = 1; j <= b.length; j++) {
      otra[j] = Math.min(otra[j - 1] + 1, fila[j] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    fila = otra;
  }
  return 1 - fila[b.length] / Math.max(a.length, b.length, 1) >= 0.4;
}

/**
 * Lo reconocido, sin los inventos: qué palabras de la frase se dan por buenas y qué texto
 * se enseña. Un invento puede acertar una palabra corriente por casualidad («Ez dut, eta
 * hiru» en «egin ohi dut»); se nota en que casi todo lo demás sobra. Quien dice solo media
 * frase no tiene palabras de sobra, y se le cuentan.
 */
export function reconocido(objetivo, oido) {
  const ok = entendidas(objetivo, oido);
  const creible = parecido(objetivo, oido) || ok.filter(Boolean).length > palabras(oido).length / 2;
  return creible ? { ok, oido } : { ok: ok.map(() => false), oido: '' };
}

/** 'all' | 'most' | 'some' | 'none': la clave del mensaje (`gym.v.*`). */
export function veredicto(ok) {
  const n = ok.filter(Boolean).length;
  if (!ok.length || !n) return 'none';
  if (n === ok.length) return 'all';
  return n >= Math.ceil(ok.length * 0.6) ? 'most' : 'some';
}
