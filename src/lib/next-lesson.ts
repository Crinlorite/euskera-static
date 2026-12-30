import type { LessonProgress } from '../stores/progress.ts';
import { lessonState, type LessonState } from './lesson-state.ts';

// «Qué toca ahora»: la siguiente lección a partir de lo que ya se guarda (sin
// campos nuevos en el progreso). Puro, para probarlo con `node --test`. Lo usan
// la página de progreso («Continuar»), el índice de nivel (unidad actual) y el
// índice de unidad, cada uno con su propio `order`.

export type NextReason = 'started' | 'after' | 'gap' | 'first';
export interface NextLesson {
  id: string;
  reason: NextReason;
}

/** Última actividad conocida de una lección (ISO UTC); '' si solo se abrió. */
export function lastActivityAt(lp: LessonProgress | undefined): string {
  if (!lp) return '';
  let at = lp.completedAt ?? '';
  for (const r of Object.values(lp.exercises ?? {})) if ((r?.lastAttemptAt ?? '') > at) at = r.lastAttemptAt;
  return at;
}

/**
 * Siguiente lección que toca:
 * 1. punto de partida = la última lección completada POR PRIMERA VEZ (empate → la más
 *    avanzada). Repasar o contestar algo de una lección anterior no la mueve;
 * 2. si DESPUÉS de ella hay una empezada con actividad posterior → esa (la más reciente);
 * 3. si no → la primera no completada que haya después en `order`
 *    (siguiente de la unidad, primera de la unidad siguiente, primera del nivel siguiente…);
 * 4. si no queda nada después → el primer hueco que quedó ATRÁS;
 * 5. sin ninguna completada → la empezada con actividad más reciente (empate → la más
 *    avanzada); sin ninguna entrada en `order` → la primera lección (`reason: 'first'`);
 * 6. todo completado → null.
 * `order` es el currículo en orden (nivel → unidad → lección); las entradas de
 * `lessons` que no estén en `order` (otros niveles, ids viejos) se ignoran.
 * Las fechas ISO UTC se comparan como cadenas.
 */
export function nextLesson(
  lessons: Record<string, LessonProgress>,
  index: Record<string, { ex: string[]; g: string[] }>,
  order: readonly string[],
): NextLesson | null {
  if (!order.length) return null;
  const stateOf = (id: string): LessonState => lessonState(lessons[id], index[id]?.ex ?? [], index[id]?.g ?? []).state;
  const done = order.map((id) => ['completed', 'perfect'].includes(stateOf(id)));
  /** La más reciente de las que cumplan `vale`; -1 si no hay ninguna. */
  const latest = (vale: (i: number) => boolean, fecha: (lp: LessonProgress) => string): number => {
    let mejor = -1;
    let at = '';
    order.forEach((id, i) => {
      if (!lessons[id] || !vale(i)) return;
      const f = fecha(lessons[id]);
      if (mejor < 0 || f >= at) {
        mejor = i;
        at = f;
      }
    });
    return mejor;
  };
  const completedAt = (lp: LessonProgress) => lp.completedAt || lastActivityAt(lp);
  const ci = latest((i) => done[i], completedAt);
  if (ci < 0) {
    const si = latest(() => true, lastActivityAt);
    return si < 0 ? { id: order[0], reason: 'first' } : { id: order[si], reason: 'started' };
  }
  const desde = completedAt(lessons[order[ci]]);
  const si = latest((i) => i > ci && !done[i] && lastActivityAt(lessons[order[i]]) > desde, lastActivityAt);
  if (si >= 0) return { id: order[si], reason: 'started' };
  for (let i = ci + 1; i < order.length; i++) if (!done[i]) return { id: order[i], reason: 'after' };
  for (let i = 0; i < ci; i++) if (!done[i]) return { id: order[i], reason: 'gap' };
  return null;
}
