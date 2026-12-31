/**
 * Buscador del Hiztegia: encuentra lo bien escrito y también lo escrito «como suena» en
 * castellano («ser modus» → «Zer moduz?»). Puro: sin red ni DOM; todo ocurre en el dispositivo.
 *
 * Solo se da por bueno lo que coincide letra a letra (sin contar mayúsculas, tildes ni signos).
 * Lo que solo suena parecido sale siempre como «quizá sea…».
 */
/** Palabra o frase en euskera y sus acepciones: [castellano, número de la lección]. */
export type Ficha = [eu: string, acepciones: Array<[es: string, leccion: number]>];
/** Lo que genera scripts/extraer_hiztegia.mjs: lecciones como [ruta, título]. */
export interface Datos { lecciones: Array<[ruta: string, titulo: string]>; fichas: Ficha[] }
export interface Hallazgos {
  /** Lo que se ha escrito, tal cual. */
  exactas: Ficha[];
  /** Frases que contienen lo escrito, palabra a palabra. */
  dentro: Ficha[];
  /** Lo escrito está en castellano. */
  castellano: Ficha[];
  /** Suena parecido: nunca se da por bueno. */
  quizas: Ficha[];
}

const TOPE = 6;

/** Minúsculas, sin tildes ni signos; la ñ se conserva. */
export function limpia(s: string): string {
  return s.normalize('NFC').toLowerCase().replace(/ñ/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'ñ')
    .replace(/(\d)[.,](?=\d)/g, '$1').replace(/[^a-zñ0-9]+/g, ' ').trim();
}

/** Cómo suena a un oído castellano, sin espacios: z, s, x, tx, ts, tz, ch y sh son una misma letra. */
export function sonido(s: string): string {
  return limpia(s)
    .replace(/gu(?=[ei])/g, 'g').replace(/qu/g, 'k').replace(/c(?=[ei])/g, 's')
    .replace(/tx|ts|tz|ch|sh|[zx]/g, 's').replace(/c/g, 'k').replace(/w/g, 'u').replace(/v/g, 'b')
    .replace(/ñ/g, 'in').replace(/ll/g, 'il').replace(/h/g, '')
    .replace(/(^| )y(?= |$)/g, '$1i').replace(/y/g, 'j')
    .replace(/ /g, '').replace(/(.)\1+/g, '$1');
}

/** Distancia de edición con letras vecinas cambiadas de sitio; corta en cuanto pasa de `max`. */
export function distancia(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let previa2: number[] = [], previa = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const fila = [i];
    let mejor = i;
    for (let j = 1; j <= b.length; j++) {
      const coste = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(previa[j] + 1, fila[j - 1] + 1, previa[j - 1] + coste);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, previa2[j - 2] + 1);
      fila.push(v);
      if (v < mejor) mejor = v;
    }
    if (mejor > max) return max + 1;
    previa2 = previa; previa = fila;
  }
  return previa[b.length];
}

/** Cuántas letras de diferencia se admiten: ninguna en lo muy corto, donde todo se parece. */
const margen = (n: number) => (n <= 4 ? 0 : n <= 8 ? 1 : n <= 14 ? 2 : 3);
/**
 * Igual, pero con lo que en castellano cambia el sentido: las tildes («cuando llegue» no es «cuando
 * llegué»), la pausa tras «no» («No, me gusta») y los signos de una cantidad («−25», «25 €», «8,50»).
 */
export function conTildes(s: string): string {
  return s.normalize('NFC').toLowerCase()
    // «No. Estoy bien» y «¡No! Puedo ir» tampoco son «No estoy bien» ni «No puedo ir».
    .replace(/(^|[^\p{L}])no\s*[.,;:!?¡¿…]+(?=[^\p{L}]*\p{L})/gu, '$1no, ').replace(/(\d)[.,](?=\d)/g, '$1').replace(/(^|[^\p{L}\d])[-−]\s*(?=\d)/gu, '$1menos ').replace(/[€%]/g, ' $& ')
    .replace(/[^a-záéíóúüñ0-9€%,]+/g, ' ').replace(/(^| )no,/g, '$1no\u0001').replace(/,/g, ' ').replace(/\u0001/g, ',')
    .replace(/ +/g, ' ').trim();
}
/** «el perro», «la casa», «unas gafas»: sin el artículo. */
const sinArticulo = (s: string) => s.replace(/^(?:el|la|los|las|un|una|unos|unas) (?=.)/, '');

/** Una forma castellana: con tildes, sin el artículo, y las dos sin tildes. Se calcula una vez. */
interface Forma { f: string; sin: string; plana: string; planaSin: string }

export interface Indice { fichas: Ficha[]; limpias: string[]; sonidos: string[]; palabras: string[][]; castellanas: Forma[][] }

/** «profesor/a» → profesor, profesora; «él/ella era/estaba» → las cuatro formas. */
function porBarras(es: string): string[] {
  const m = /(\p{L}+)((?:\/\p{L}+)+)/u.exec(es);
  if (!m) return [es];
  const opciones = [m[1], ...m[2].slice(1).split('/').map((y) => (/^as?$/.test(y) ? m[1].replace(/[oe]s?$/, '') + y : y))];
  const antes = es.slice(0, m.index), resto = porBarras(es.slice(m.index + m[0].length));
  return opciones.flatMap((o) => resto.map((r) => antes + o + r)).slice(0, 24);
}

/** «cuando llego / llegue» → cuando llego, cuando llegue; «él / ella lo» → él lo, ella lo. */
function porAlternativas(es: string): string[] {
  const partes = es.split(/\s+\/\s+/).map((p) => p.trim().split(/\s+/));
  if (partes.length < 2) return [es];
  const larga = partes.reduce((n, p, i) => (p.length > partes[n].length ? i : n), 0), L = partes[larga];
  return partes.map((p, i) => (p.length === L.length ? p
    : i > larga ? [...L.slice(0, L.length - p.length), ...p] : [...p, ...L.slice(p.length)]).join(' '));
}

/**
 * Formas en que se puede buscar una traducción, con sus tildes: tal cual, y sin lo que va entre
 * paréntesis con cada alternativa desplegada. Las comas solo separan si es una lista de sinónimos de
 * una sola palabra vasca («luego, después»): «La cuenta, por favor» daría equivalencias falsas.
 */
export function enCastellano(es: string, unaPalabra: boolean): string[] {
  const limpio = es.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const formas = porAlternativas(limpio).flatMap(porBarras);
  if (unaPalabra) {
    // «finalmente / al final»: de una sola palabra vasca, cada lado vale también solo.
    const lados = limpio.split(/\s+\/\s+/);
    if (lados.length > 1 && !lados.some((p) => /^(?:yo|tú|él|ella|nosotros|vosotros|ellos|ellas)$/i.test(p.trim()))) formas.push(...lados.flatMap(porBarras));
    const partes = limpio.split(/[,;]/).map((p) => p.trim());
    if (partes.length > 1 && partes.every((p) => p && !sinArticulo(conTildes(p)).includes(' '))) formas.push(...partes.flatMap(porBarras));
  }
  return [...new Set([es, limpio, ...formas].map(conTildes).filter(Boolean))];
}

export function prepara(fichas: Ficha[]): Indice {
  return {
    fichas,
    limpias: fichas.map((f) => limpia(f[0])),
    sonidos: fichas.map((f) => sonido(f[0])),
    palabras: fichas.map((f) => limpia(f[0]).split(' ').map(sonido)),
    castellanas: fichas.map((f) => f[1].flatMap(([es]) => (f[0].includes('/') ? [conTildes(es)] : enCastellano(es, !limpia(f[0]).includes(' '))))
      .map((v) => ({ f: v, sin: sinArticulo(v), plana: limpia(v), planaSin: limpia(sinArticulo(v)) }))),
  };
}

const VACIO: Hallazgos = { exactas: [], dentro: [], castellano: [], quizas: [] };

export function busca(texto: string, x: Indice): Hallazgos {
  const q = limpia(texto);
  if (q.length < 2) return VACIO;
  const de = (i: number) => x.fichas[i];
  const indices = x.fichas.map((_, i) => i);
  // Una pregunta no es su afirmación: «¿Quedamos?» y «Quedaremos», «Geratuko gara?» y «Geratuko gara».
  const pregunta = /[¿?]/.test(texto), cantidad = /[€%]|[-−]\s*\d/.test(texto);
  const distinta = (i: number) => (x.fichas[i][0].includes('?') === pregunta ? 0 : 1);
  const exactas = indices.filter((i) => x.limpias[i] === q).sort((a, b) => distinta(a) - distinta(b));
  const dentro = cantidad ? [] : indices.filter((i) => x.limpias[i] !== q && ` ${x.limpias[i]} `.includes(` ${q} `))
    .sort((a, b) => x.limpias[a].length - x.limpias[b].length);
  const corto = (a: number, b: number) => distinta(a) - distinta(b) || x.limpias[a].length - x.limpias[b].length;
  const con = (vale: (v: Forma) => boolean) => indices.filter((i) => x.castellanas[i].some(vale)).sort(corto);
  // Primero lo que dice exactamente eso; si no hay, lo mismo con artículo («perro» → «el perro»).
  const c = conTildes(texto);
  let castellano = con((v) => v.f === c);
  if (!castellano.length) castellano = con((v) => v.sin === c);
  if (pregunta) castellano = castellano.filter((i) => !distinta(i));
  // Sin sus tildes («buenos dias») o quitando un artículo que sí se ha escrito, solo da para un «quizá».
  const cSin = sinArticulo(c);
  // Con una cantidad o un «no,» de por medio, lo parecido puede ser justo lo contrario: mejor nada.
  const delicada = cantidad || /(^| )no,/.test(c);
  const casi = castellano.length || delicada ? [] : con((v) => v.plana === q || v.planaSin === q || v.f === cSin);
  let quizas: number[] = [];
  if (!exactas.length) {
    const s = sonido(texto), max = margen(s.length);
    quizas = s.length < 2 ? [] : indices
      // «eche» → «etxea»: en las lecciones los nombres llevan el artículo, la -a del final.
      .map((i) => ({ i, l: 0, d: x.sonidos[i] === `${s}a` && x.palabras[i].length === 1 ? 0 : distancia(s, x.sonidos[i], max) }))
      // Con alguna letra distinta, al menos han de empezar y acabar igual.
      .filter((r) => r.d <= max && !dentro.includes(r.i)
        && (r.d === 0 || (s[0] === x.sonidos[r.i][0] && s.slice(-1) === x.sonidos[r.i].slice(-1))))
      .map((r) => ({ ...r, l: distancia(q, x.limpias[r.i], 12) }))
      .sort((a, b) => a.d - b.d || a.l - b.l)
      // Con algo que suena igual, lo que solo se parece estorba.
      .filter((r, _n, todos) => r.d === todos[0].d || todos[0].d > 0)
      // Si lo escrito es castellano, solo se propone lo que suena igual.
      .filter((r) => r.d === 0 || !castellano.length)
      .map((r) => r.i);
    if (casi.length && !dentro.length) quizas = [...casi, ...quizas.filter((i) => !casi.includes(i) && sonido(texto) === x.sonidos[i])];
    // Una palabra suelta escrita como suena, dentro de una frase: «modus» → «Zer moduz?».
    if (!quizas.length && !castellano.length && !dentro.length && s.length > 3) {
      quizas = indices.filter((i) => x.palabras[i].includes(s)).sort((a, b) => x.limpias[a].length - x.limpias[b].length);
    }
  }
  // Nada con ese significado exacto: al menos, las frases donde sale («gracias», «quiero»), con sus tildes.
  if (!exactas.length && !dentro.length && !castellano.length && !quizas.length && c.length > 2) {
    dentro.push(...con((v) => ` ${v.f} `.includes(` ${c} `)));
    if (!dentro.length && !delicada) quizas = con((v) => ` ${v.plana} `.includes(` ${q} `));
  }
  return {
    exactas: exactas.slice(0, TOPE).map(de), dentro: dentro.slice(0, TOPE).map(de),
    castellano: castellano.slice(0, TOPE).map(de), quizas: quizas.slice(0, 3).map(de),
  };
}
