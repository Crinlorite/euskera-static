type HapticType = 'success' | 'warning' | 'error' | 'light' | 'selection';

interface KaixoBridge {
  platform: string;
  speak(text: string, lang?: string): void;
  haptic(type: HapticType): void;
  saveProgress(s: ProgressSummary): void;
  /** Estado del respaldo opcional en la nube del propio usuario (iCloud / Google). */
  cloudSync?: { supported: boolean; enabled: boolean };
  /** Activa o desactiva ese respaldo. Apagado por defecto: lo decide el usuario. */
  setCloudSync?(enabled: boolean): void;
  /** Progreso COMPLETO (código `P1.…`) para que el nativo lo respalde en el dispositivo. */
  syncProgress?(hash: string, lastUpdated: string): void;
  share(hash: string): void;
  requestNotifications?(): void;
  /** Resultado de una lección terminada; el nativo decide si pide la reseña. */
  requestReview?(correct: number, total: number): void;
  /** La app sabe cobrar propinas (src/lib/propinas.mjs). Contesta con el evento `kaixo-propinas`. */
  tips?: boolean;
  loadTips?(): void;
  buyTip?(id: string): void;
}
interface ProgressSummary {
  streak: number; longest: number; lessonsCompleted: number; lastStudied: string;
}
declare global { interface Window { Kaixo?: KaixoBridge } }

const bridge = (): KaixoBridge | undefined =>
  typeof window !== 'undefined' ? window.Kaixo : undefined;

/** True si corre dentro de la app (iOS, o Android desde la 2.0). */
export const isNative = (): boolean => !!bridge()?.platform;

/** 'ios' o 'android' dentro de la app; undefined en un navegador. */
export const nativePlatform = (): string | undefined => bridge()?.platform;

/** True si se puede pronunciar (puente nativo o SpeechSynthesis del navegador). */
export const canSpeak = (): boolean =>
  !!bridge()?.speak || (typeof window !== 'undefined' && 'speechSynthesis' in window);

export function speak(text: string): void {
  const t = text?.trim();
  if (!t) return;
  const b = bridge();
  if (b?.speak) { b.speak(t, 'eu-ES'); return; }
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const run = () => {
    const voices = window.speechSynthesis.getVoices();
    // Prioriza euskera; si no hay, español. Nunca el idioma del sistema.
    const v =
      voices.find((x) => x.lang?.toLowerCase().startsWith('eu')) ||
      voices.find((x) => x.lang?.toLowerCase().startsWith('es'));
    if (!v) return;
    const u = new SpeechSynthesisUtterance(t);
    u.voice = v;
    u.lang = v.lang;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  };
  if (window.speechSynthesis.getVoices().length) run();
  else window.speechSynthesis.addEventListener('voiceschanged', run, { once: true });
}

export function haptic(type: HapticType): void {
  const b = bridge();
  if (b?.haptic) { b.haptic(type); return; }
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    const pattern = type === 'success' ? 20 : type === 'error' ? [40, 40, 40] : 10;
    navigator.vibrate(pattern as number | number[]);
  }
}

/** Permiso de los recordatorios, tras acabar un repaso. iOS solo lo pregunta una vez; sin app, nada. */
export function requestNotifications(): void {
  bridge()?.requestNotifications?.();
}

/** Devuelve true si lo gestionó el puente nativo (para cortar el flujo web). */
export function shareProgress(hash: string): boolean {
  const b = bridge();
  if (b?.share) { b.share(hash); return true; }
  return false;
}

export function saveProgress(s: ProgressSummary): void {
  bridge()?.saveProgress?.(s);
}

/** Manda el progreso completo al wrapper nativo, si lo soporta. Silencioso en web. */
export function syncProgressToNative(hash: string, lastUpdated: string): void {
  bridge()?.syncProgress?.(hash, lastUpdated);
}

/**
 * ¿Puede el binario nativo pedir la reseña? Se comprueba la CAPACIDAD concreta,
 * no la mera presencia del puente: durante los días de revisión de una versión
 * hay usuarios con el binario viejo (sin `requestReview` y sin apertura nativa
 * de la App Store), y ahí no debe ofrecerse nada — degrada sin romper.
 */
export const canRequestReview = (): boolean => typeof bridge()?.requestReview === 'function';

/**
 * Avisa al nativo de que se ha terminado una lección. NO pide la reseña por sí
 * mismo: el gate nativo (≥80 % de acierto, y solo en la 3.ª/10.ª/25.ª buena
 * lección) decide, y por encima manda la cuota de Apple. Nunca se llama tras un
 * fallo ni al arrancar. En web normal es un no-op.
 */
export function requestReview(correct: number, total: number): void {
  if (total <= 0) return;
  try { bridge()?.requestReview?.(correct, total); } catch { /* nativo ausente */ }
}

/**
 * ¿Ofrece este binario el respaldo opcional en la nube del usuario? Se comprueba
 * la capacidad concreta: con binarios antiguos no existe y no se ofrece nada.
 */
export const canCloudSync = (): boolean => !!bridge()?.cloudSync?.supported && typeof bridge()?.setCloudSync === 'function';

/** ¿Lo tiene ACTIVADO? Por defecto no: nada sale del dispositivo sin permiso. */
export const isCloudSyncEnabled = (): boolean => !!bridge()?.cloudSync?.enabled;

/** Activa/desactiva el respaldo. Al desactivar, el nativo borra lo ya subido. */
export function setCloudSync(enabled: boolean): void {
  const b = bridge();
  if (!b?.setCloudSync) return;
  b.setCloudSync(enabled);
  if (b.cloudSync) b.cloudSync.enabled = enabled;   // refleja el cambio sin recargar
}
