/**
 * Orden en que se enseñan las opciones de un ejercicio de elegir.
 *
 * En el contenido la correcta cae casi siempre en el mismo sitio (en A1, la segunda en más
 * de la mitad), y quien estudia acaba acertando por la posición. Aquí se barajan al pintar.
 *
 * El orden sale del id del ejercicio, no del azar: el HTML ya viene hecho del servidor y el
 * navegador tiene que calcular el mismo. Al repetir (`vez`), cambia, y la correcta no se
 * queda en el sitio de la vez anterior.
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

function baraja(id: string, cuantas: number, vez: number): number[] {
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

/**
 * Índices de las opciones en el orden en que hay que pintarlas. Con `correcta` (su índice)
 * y `sitio` (dónde sale la primera vez, ver `sitiosCorrecta`), la correcta avanza un puesto
 * en cada `vez`: volver a un ejercicio nunca la enseña donde estaba.
 */
export function ordenOpciones(id: string, cuantas: number, vez = 0, correcta = -1, sitio = -1): number[] {
  const orden = baraja(id, cuantas, vez);
  if (correcta < 0 || ORDEN_FIJO.has(id)) return orden;
  const inicio = sitio >= 0 ? sitio : baraja(id, cuantas, 0).indexOf(correcta);
  const destino = (inicio + vez) % cuantas;
  const actual = orden.indexOf(correcta);
  [orden[actual], orden[destino]] = [orden[destino], orden[actual]];
  return orden;
}

/**
 * Sitio de la correcta, la primera vez, en cada ejercicio de elegir de una lección: el que
 * sale al barajar, salvo que sea el del anterior; entonces se mueve a otro. Sin esto, en una
 * de cada cuatro lecciones las dos primeras respuestas caían en el mismo sitio.
 */
export function sitiosCorrecta(
  ejercicios: ReadonlyArray<{ id: string; type: string; options?: string[]; answer?: number }>,
): Record<string, number> {
  const sitios: Record<string, number> = {};
  let anterior = -1;
  for (const { id, type, options, answer } of ejercicios) {
    if (type !== 'multiple-choice' || !options || answer === undefined) continue;
    let sitio = baraja(id, options.length, 0).indexOf(answer);
    if (sitio === anterior && options.length > 1 && !ORDEN_FIJO.has(id)) {
      sitio = (sitio + 1 + (semilla(id) % (options.length - 1))) % options.length;
    }
    sitios[id] = sitio;
    anterior = sitio;
  }
  return sitios;
}
