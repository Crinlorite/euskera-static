// Banco de audio en euskera.
// El manifest mapea la frase normalizada → MP3 en /audio/eu/. Se importa en
// las islas (bundle compartido), así funciona también offline en la PWA.
import manifest from '../data/audio-eu.json';

const M = manifest as Record<string, string>;

const key = (t: string) => t.trim().toLowerCase().normalize('NFC');

export function hasEuAudio(text: string): boolean {
  return !!M[key(text)];
}

let current: HTMLAudioElement | null = null;

/** Corta la grabación en curso, también la que aún se esté descargando. */
export function stopEu(): void {
  const audio = current;
  current = null;
  audio?.pause();
}

/**
 * Reproduce la frase si está en el banco; false si no (→ fallback speak()).
 * `onFail`: estaba, pero no ha podido sonar (sin conexión y sin guardar).
 */
export function playEu(text: string, onFail?: () => void): boolean {
  stopEu(); // también si esta no está grabada: la anterior ya no pinta nada
  const f = M[key(text)];
  if (!f) return false;
  const audio = (current = new Audio(`/audio/eu/${f}`));
  // Si entretanto se ha pedido otra, la interrupción es a propósito.
  audio.play().catch(() => { if (current === audio) onFail?.(); });
  return true;
}
