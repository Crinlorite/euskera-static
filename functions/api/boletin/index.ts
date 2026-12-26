// CF Pages Function — POST /api/boletin
//
// Primer paso del alta en las novedades por correo (página Auzolan): comprueba
// que no es un robot y envía el enlace de confirmación. No guarda el correo.
//
// Env en CF Pages:
//   RESEND_API_KEY           clave de Resend con permiso para guardar contactos
//   BOLETIN_SECRET           secreto con el que se firma el enlace
//   TURNSTILE_SECRET         secreto server-side de Turnstile (obligatorio aquí)
//   JOLAS_DB o WAITLIST_DB   D1 con la tabla `boletin_envios` (schema-boletin.sql)
import { validaAlta, apartaEnvio, enviaConfirmacion } from '../_lib/boletin.mjs';

interface Env {
  RESEND_API_KEY?: string;
  BOLETIN_SECRET?: string;
  TURNSTILE_SECRET?: string;
  JOLAS_DB?: D1Database;
  WAITLIST_DB?: D1Database;
}
type Alta = { ok: true; correo: string; idioma: string; locale: string } | { ok: false; code: string };

const responde = (cuerpo: unknown, status: number) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } });
const fallo = (code: string, status: number) => responde({ error: { code } }, status);

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const db = env.JOLAS_DB ?? env.WAITLIST_DB;
  if (!env.RESEND_API_KEY || !env.BOLETIN_SECRET || !env.TURNSTILE_SECRET || !db) return fallo('sin_configurar', 503);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fallo('bad_json', 400);
  }
  const alta = validaAlta(body) as Alta;
  if (!alta.ok) return fallo(alta.code, 400);

  const token = String((body as { turnstileToken?: unknown }).turnstileToken ?? '');
  if (!token) return fallo('turnstile', 403);
  const form = new FormData();
  form.set('secret', env.TURNSTILE_SECRET);
  form.set('response', token);
  // Sin `remoteip`: la IP no se reenvía ni se guarda.
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
  if (!((await r.json()) as { success?: boolean }).success) return fallo('turnstile', 403);

  if (!(await apartaEnvio(db))) return fallo('cupo', 503);
  const enviado = await enviaConfirmacion({ claveApi: env.RESEND_API_KEY, secreto: env.BOLETIN_SECRET }, alta);
  return enviado ? responde({ ok: true }, 202) : fallo('envio', 502);
};
