// Euskera dentro de páginas de derecha a izquierda (ar, ary). El navegador coloca los signos y
// los trozos sueltos según la dirección de la página: «Ane dago?» se veía «?Ane dago», y una
// frase con negritas, con las palabras al revés. Aquí cada frase en euskera va en su <bdi>.
const ARABE = /[\u0600-\u06ff]/;
const LETRA = /[a-zñü]/i;
const BLOQUE = /(<\/?(?:table|thead|tbody|tr|td|th|p|h[1-6]|li|ul|ol|blockquote|div|pre|section|header|article|hr)\b[^>]*>)/i;
const ETIQUETA = /(<[^>]+>|&[#\w]+;)/;
/** Trozo en euskera que acaba en signo: «Nor da?», «Kaixo!», «Ba al dago…?». */
const CON_SIGNO = /[a-zñü][^\u0600-\u06ff()«»“”"]*[?!…]+/gi;
/** Dos o más fragmentos marcados seguidos: *joan* **nintzen**. */
const SEGUIDOS = /<(em|strong|code)>[^<\u0600-\u06ff]*<\/\1>(?:\s*<(em|strong|code)>[^<\u0600-\u06ff]*<\/\2>)+/g;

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
  return html
    .replace(SEGUIDOS, (m) => aisla(m))
    .split(/(<bdi dir="ltr">[\s\S]*?<\/bdi>)/)
    .map((zona) => (zona.startsWith('<bdi') ? zona
      : zona.split(ETIQUETA).map((x) => (/^[<&]/.test(x) ? x : x.replace(CON_SIGNO, aisla))).join('')))
    .join('');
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
