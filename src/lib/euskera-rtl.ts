// Euskera dentro de páginas de derecha a izquierda (ar, ary). El navegador coloca los signos y
// los trozos sueltos según la dirección de la página: «Ane dago?» se veía «?Ane dago», y una
// frase con negritas, con las palabras al revés. Aquí cada frase en euskera va en su <bdi>.
const ARABE = /[\u0600-\u06ff]/;
const LETRA = /[a-zñü]/i;
const BLOQUE = /(<\/?(?:table|thead|tbody|tr|td|th|p|h[1-6]|li|ul|ol|blockquote|div|pre|section|header|article|hr)\b[^>]*>)/i;
/** Trozo en euskera que acaba en signo: «Nor da?», «Kaixo!», «Ba al dago…?». */
const CON_SIGNO = /[a-zñü][^\u0600-\u06ff()«»“”"]*[?!…]+/gi;
/** Dos o más fragmentos marcados seguidos: *joan* **nintzen**. */
const MARCADO = '<(?:em|strong|code)>[^<\\u0600-\\u06ff]*</(?:em|strong|code)>';
const SEGUIDOS_APARTE = new RegExp(`(${MARCADO}(?:\\s*${MARCADO})+)`);

const visible = (html: string) => html.replace(/<[^>]+>|&[#\w]+;/g, '');
const aisla = (html: string) => `<bdi dir="ltr">${html}</bdi>`;

function equilibrado(html: string): boolean {
  let n = 0;
  for (const [, cierra, nombre] of html.matchAll(/<(\/?)([a-z][\w-]*)[^>]*>/gi)) {
    if (/^(br|img|input|wbr)$/i.test(nombre)) continue;
    n += cierra ? -1 : 1;
    if (n < 0) return false;
  }
  return n === 0;
}

/** Texto en línea (sin bloques), ya escapado. */
export function euskeraEnLinea(html: string): string {
  const texto = visible(html);
  if (!LETRA.test(texto)) return html;
  if (!ARABE.test(texto) && equilibrado(html)) {
    const [, antes, dentro, despues] = /^(\s*)([\s\S]*?)(\s*)$/.exec(html)!;
    return antes + aisla(dentro) + despues;
  }
  return html.split(SEGUIDOS_APARTE)
    .map((zona, i) => (i % 2 ? aisla(zona) : conBordes(zona))).join('');
}

const PIEZAS = /<(em|strong|code)>[\s\S]*?<\/\1>|<[^>]+>|&[#\w]+;|\.{3}|[\s\S]/g;
/** El hueco de un ejercicio, «___», va con el euskera: «non dago tren-___?». */
const ES_LATINA = /^[a-zà-ÿ_]$/i;
/** Letras árabes y la marca invisible U+200F; la coma «،» no corta un tramo, y el alargamiento «ـ» no une. */
const ES_ARABE = /^[\u0600-\u060b\u060d-\u06ff\u200f]$/;
const UNE = /^[\u0600-\u060b\u060d-\u063f\u0641-\u06ff]$/;
const GUION = /^[-‑]$/, PUNTOS = /^(?:…|\.{3})$/, CIFRA = /^[\d:.]$/, SIGNO = /^(?:[?!…]|\.{3})$/;

/**
 * Tramos latinos con un signo en el borde: «-tzea», «ba-», «(e)an», «8-etan», «…-n nago». El
 * navegador ordena bien el tramo entero («eros(i) + -tera → erostera»), pero deja el signo del
 * borde al otro lado. Se aísla el tramo completo, nunca un trozo de dentro: las palabras no se mueven.
 */
function conBordes(html: string): string {
  const s: string[] = [], tipo: Array<'latina' | 'corta' | ''> = [];
  for (const [pieza, marca] of html.matchAll(PIEZAS)) {
    let sale = pieza, t: 'latina' | 'corta' | '' = ES_LATINA.test(pieza) ? 'latina' : ES_ARABE.test(pieza) ? 'corta' : '';
    if (marca) {
      const dentro = pieza.slice(marca.length + 2, -marca.length - 3), texto = visible(dentro);
      const euskera = LETRA.test(texto) && !ARABE.test(texto);
      // Un guion suelto delante de un fragmento marcado es suyo: -<strong>ero</strong>.
      if (euskera && GUION.test(s[s.length - 1] ?? '') && !/[a-zà-ÿ\d)]$/i.test(s[s.length - 2] ?? '')) t = 'latina';
      else if (!euskera || /^[^a-zà-ÿ]|[^a-zà-ÿ]$/i.test(texto)) {
        // Una fórmula que empieza en euskera («-tzea + صفة + da») se lee entera de izquierda a derecha.
        const con = euskeraEnLinea(dentro), empieza = /[a-zà-ÿ\u0600-\u06ff]/i.exec(texto)?.[0] ?? '';
        const formula = !euskera && ES_LATINA.test(empieza) && /^[^a-zà-ÿ\u0600-\u06ff]*<bdi/i.test(con.replace(/<(?!bdi)[^>]+>/g, ''));
        sale = `<${marca}>${formula ? aisla(dentro) : con}</${marca}>`;
      }
    } else if (/^</.test(pieza)) t = 'corta';
    s.push(sale); tipo.push(t);
  }
  const es = (re: RegExp, i: number) => re.test(s[i] ?? '');
  let out = '', hecho = 0;
  /** Lo que queda suelto: solo se aíslan las frases que acaban en «?», «!» o «…». */
  const suelto = (hasta: number) => {
    let texto = '';
    const vacia = () => { out += texto.replace(CON_SIGNO, (m) => aisla(m)); texto = ''; };
    for (; hecho < hasta; hecho++) {
      if (/^[<&]/.test(s[hecho]) && s[hecho].length > 1) { vacia(); out += s[hecho]; } else texto += s[hecho];
    }
    vacia();
  };
  for (let i = 0; i < s.length; i++) {
    if (tipo[i] !== 'latina') continue;
    let ini = i, fin = i;
    const abiertos: number[] = [];
    for (let k = i + 1; k < s.length && tipo[k] !== 'corta'; k++) {
      if (s[k] === '(') abiertos.push(k);
      else if (s[k] === ')' && abiertos.pop() === undefined) {
        // Paréntesis de la propia palabra, «(e)an», o de la fórmula, «(ea) -n»; si no, corta.
        const sigue = es(ES_LATINA, k + 1) || (s[k + 1] === ' ' && es(GUION, k + 2) && es(ES_LATINA, k + 3));
        if (ini !== i || s[i - 1] !== '(' || !sigue) break;
        ini = i - 1;
      }
      if (tipo[k] === 'latina') fin = k;
    }
    // Un paréntesis que se abre en el tramo y no se cierra en él se queda fuera, con lo que lleva.
    const cerrado: number[] = [];
    let corte = -1;
    for (let k = ini; k <= fin; k++) if (s[k] === '(') cerrado.push(k); else if (s[k] === ')') cerrado.pop();
    if (cerrado.length) {
      let k = fin + 1;
      for (let n = cerrado.length; n && s[k] === ')'; k++) n--;
      if (k - fin - 1 === cerrado.length) fin = k - 1; else corte = cerrado[0];
    }
    if (corte >= 0) for (fin = corte - 1; fin > i && tipo[fin] !== 'latina';) fin--;
    if (fin < i) ini = fin = i;
    // Lo que va pegado delante y detrás.
    let a = ini, z = fin + 1;
    // «الساعة-ak»: el guion une la palabra árabe y se queda. «و-an» (y -an): ya es del sufijo.
    const unida = (k: number) => es(UNE, k) && es(ES_ARABE, k - 1);
    if (es(GUION, a - 1) && !unida(a - 2)) a--;
    if (es(/^\d$/, a - 1)) while (es(CIFRA, a - 1)) a--;
    else if (es(PUNTOS, a - 1) && !unida(a - 2)) a--;
    if (es(GUION, z) && tipo[z + 1] !== 'corta') z++;
    // Con «?» en medio y otro sufijo detrás, tampoco se puede partir: «egingo duzu?, -tzeko asmoa».
    const entero = a < i || z > fin + 1 || /[?!…][^a-zà-ÿ]*[-‑]/i.test(s.slice(a, z).join(''));
    if (entero) {
      while (es(SIGNO, z)) z++;
      suelto(a); out += aisla(s.slice(a, z).join('')); hecho = z;
    }
    i = z - 1;
  }
  suelto(s.length);
  return out;
}

/** Lo mismo para texto sin etiquetas (título de la pestaña, descripción): con los signos U+2066 y U+2069. */
export function euskeraEnTexto(texto: string): string {
  return euskeraEnLinea(texto).replace(/<bdi dir="ltr">/g, '\u2066').replace(/<\/bdi>/g, '\u2069');
}

/** HTML con bloques (párrafos, tablas, listas): cada bloque por su lado. */
export function euskeraEnBloques(html: string): string {
  return html.split(BLOQUE).map((x, i) => (i % 2 ? x : euskeraEnLinea(x))).join('');
}

/**
 * Enunciado con hueco: [lo de antes, el euskera hasta el hueco, el euskera tras el hueco, lo de
 * después]. Lo de en medio, con el hueco dentro, se pinta de izquierda a derecha.
 */
export function partesDelHueco(antes: string, despues: string): [string, string, string, string] {
  let i = 0;
  for (let k = antes.length - 1; k >= 0; k--) if (ARABE.test(antes[k])) { i = k + 1; break; }
  i += /^(?:<\/[^>]+>|&[#\w]+;|[\s:،؛؟.,)\-–—=→])*/.exec(antes.slice(i))![0].length;
  let j = despues.search(ARABE);
  if (j < 0) j = despues.length;
  const cola = /(?:<[a-z][^>]*>|&[#\w]+;|[\s(«:،\-–—=→])*$/i.exec(despues.slice(0, j))![0].length;
  if (!equilibrado(antes.slice(i)) || !equilibrado(despues.slice(0, j - cola))) return [antes, '', '', despues];
  return [antes.slice(0, i), antes.slice(i), despues.slice(0, j - cola), despues.slice(j - cola)];
}
