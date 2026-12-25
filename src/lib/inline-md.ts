import { euskeraEnLinea } from './euskera-rtl.ts';

// Formato mínimo para textos cortos (enunciados, opciones, tarjetas y explicaciones): escapa el
// HTML y solo entiende **negrita**, *cursiva* y `código`, sin cruzar líneas.
const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** `rtl`: la página va de derecha a izquierda, y el euskera necesita su propia dirección. */
export function inlineMd(text: string, rtl = false): string {
  const html = text
    .replace(/[&<>"']/g, (c) => ESC[c])
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  return rtl ? euskeraEnLinea(html) : html;
}

/**
 * Enunciado partido por el hueco. Si el énfasis lo cruza («*Etxera ___ naiz*»), cada mitad se
 * marca por su lado; si no, quedaría un asterisco suelto a cada lado.
 */
export function inlineMdConHueco(antes: string, despues: string): [string, string] {
  const abre = antes.lastIndexOf('*'), cierra = despues.indexOf('*');
  if ((antes.split('*').length - 1) % 2 === 1 && (despues.split('*').length - 1) % 2 === 1) {
    const cola = antes.slice(abre + 1), cabeza = despues.slice(0, cierra);
    const em = (s: string) => (s.trim() ? `<em>${inlineMd(s)}</em>` : s);
    return [inlineMd(antes.slice(0, abre)) + em(cola), em(cabeza) + inlineMd(despues.slice(cierra + 1))];
  }
  return [inlineMd(antes), inlineMd(despues)];
}
