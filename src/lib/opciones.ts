/**
 * Orden en que se enseñan las opciones de un ejercicio de elegir.
 *
 * En el contenido la correcta cae casi siempre en el mismo sitio (en A1, la segunda en más
 * de la mitad), y quien estudia acaba acertando por la posición. Aquí se barajan al pintar.
 *
 * El orden sale del id del ejercicio, no del azar: el HTML ya viene hecho del servidor y el
 * navegador tiene que calcular el mismo. Al repetir (`vez`), cambia.
 */

/** Opciones o explicaciones que hablan de su posición («Las dos primeras», «La opción 2», «La última confunde…»). */
export const ORDEN_FIJO = new Set([
  'ex-01-zedi-mc2', 'ex-04-nm-mc3',
  'ex-a2-na4-mc2', 'ex-a2-ko3-mc3',
  'ex-b1-kn-04-mc3',
  'ex-b2-adi2-mc2', 'ex-b2-adi4-mc2',
  'ex-c1-saia-02-mc1', 'ex-c1-saia-04-mc4', 'ex-c1-argu-01-mc1', 'ex-c1-erre-01-mc1',
  'ex-eg-id1-mc1',
]);

function semilla(texto: string): number {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Índices de las opciones en el orden en que hay que pintarlas. */
export function ordenOpciones(id: string, cuantas: number, vez = 0): number[] {
  const orden = Array.from({ length: cuantas }, (_, i) => i);
  if (ORDEN_FIJO.has(id)) return orden;
  let s = semilla(`${id}#${vez}`);
  for (let i = cuantas - 1; i > 0; i--) {
    s = (s + 0x6d2b79f5) >>> 0;                       // mulberry32
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const j = Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * (i + 1));
    [orden[i], orden[j]] = [orden[j], orden[i]];
  }
  return orden;
}
