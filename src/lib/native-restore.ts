import { getProgress, migrate, saveNow, setProgress, type ProgressV1 } from '../stores/progress.ts';
import { canInflate, decodeHash } from '../stores/progress-hash.ts';
import { mergeProgress, sameProgress } from '../stores/progress-merge.ts';

/**
 * Puerta que el wrapper nativo (iOS) usa para devolver el progreso respaldado en
 * su respaldo local. El nativo no puede tocar el localStorage del WKWebView, así que la web
 * expone estas tres primitivas y **la decisión de cuándo restaurar la toma el
 * nativo**, que es quien conoce la fecha del respaldo.
 *
 * `merge` es no destructiva por construcción (ver progress-merge.ts): solo puede
 * añadir lecciones o subir puntuaciones, nunca quitar. Por eso se puede llamar
 * sin preguntar al usuario.
 */
export interface KaixoWebApi {
  /** ISO del progreso local; cadena vacía si no hay nada guardado. */
  lastUpdated(): string;
  /** True si aquí no hay ninguna lección empezada (instalación limpia o purga). */
  isEmpty(): boolean;
  /**
   * Fusiona un código de progreso con el local. Devuelve cuántas lecciones se
   * añadieron y si cambió algo (`changed`, aditivo: los binarios actuales lo ignoran).
   */
  merge(hash: string): Promise<{ ok: boolean; added: number; changed: boolean; saved?: boolean }>;
}

/** Suma de intentos de todos los ejercicios: si sube, la fusión trajo trabajo nuevo. */
function totalAttempts(p: ProgressV1): number {
  let n = 0;
  for (const l of Object.values(p.lessons)) {
    for (const e of Object.values(l.exercises ?? {})) n += e.attempts || 0;
  }
  return n;
}

const completedCount = (p: ProgressV1): number =>
  Object.values(p.lessons).filter((l) => l.status === 'completed').length;

declare global {
  interface Window {
    KaixoWeb?: KaixoWebApi;
  }
}

if (typeof window !== 'undefined') {
  window.KaixoWeb = {
    lastUpdated: () => getProgress().lastUpdated ?? '',
    isEmpty: () => Object.keys(getProgress().lessons).length === 0,
    async merge(hash: string) {
      const decoded = await decodeHash(hash);
      // Si es el navegador el que no sabe abrirla, la copia está bien: `saved: false` hace
      // que la app la conserve en vez de poner encima lo poco que haya aquí.
      if (!decoded) {
        const kept = hash?.trim().startsWith('P1.') && !canInflate();
        return { ok: false, added: 0, changed: false, ...(kept ? { saved: false } : {}) };
      }
      // Por migrate(): claves antiguas traducidas, esquemas superiores conservados
      // y `achievements` siempre presente. Antes se fusionaba el remoto en crudo.
      const remote = migrate(decoded);
      const local = getProgress();
      const merged = mergeProgress(local, remote);
      const added = Object.keys(merged.lessons).length - Object.keys(local.lessons).length;
      const newAchievements =
        Object.keys(merged.achievements ?? {}).length - Object.keys(local.achievements ?? {}).length;
      const changed =
        added > 0 ||
        newAchievements > 0 ||
        totalAttempts(merged) > totalAttempts(local) ||
        completedCount(merged) > completedCount(local);
      // Si la copia ya lo tenía todo, no es un guardado nuevo: con otra fecha, dos
      // dispositivos abiertos a la vez se la estarían mandando sin parar.
      setProgress(merged, sameProgress(merged, remote) ? merged.lastUpdated : undefined);
      // Sin esperar al debounce: si la app se cierra ahora, el progreso recuperado
      // ya está en disco.
      // `saved: false` avisa a las apps de que NO den por hecha la recuperación (un código
      // ilegible también es ok: false, pero ahí repetir no sirve de nada).
      if (!saveNow()) return { ok: false, added: 0, changed: false, saved: false };
      // La web antigua en caché también devolvía ok si fallaba la escritura.
      return { ok: true, added, changed, saved: true };
    },
  };
}
