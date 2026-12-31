// CF Pages Function — POST /api/boletin/confirmar
//
// Segundo paso: quien abre el enlace del correo pulsa «Confirmar» y entonces, y
// solo entonces, su correo entra en la lista de Resend. Es un POST con botón y no
// una visita para que los antivirus que abren enlaces no confirmen por nadie.
//
// Env en CF Pages: RESEND_API_KEY y BOLETIN_SECRET (ver index.ts), y
//   BOLETIN_SEGMENTO_ES, BOLETIN_SEGMENTO_EN   identificadores de las dos listas
import { leeToken, altaContacto, recienHecho, marcaHecho } from '../_lib/boletin.mjs';

interface Env {
  RESEND_API_KEY?: string;
  BOLETIN_SECRET?: string;
  BOLETIN_SEGMENTO_ES?: string;
  BOLETIN_SEGMENTO_EN?: string;
}

const responde = (cuerpo: unknown, status: number) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } });
const fallo = (code: string, status: number) => responde({ error: { code } }, status);

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const { RESEND_API_KEY: claveApi, BOLETIN_SECRET: secreto, BOLETIN_SEGMENTO_ES: es, BOLETIN_SEGMENTO_EN: en } = env;
  if (!claveApi || !secreto || !es || !en) return fallo('sin_configurar', 503);

  let token: unknown;
  try {
    token = ((await request.json()) as { token?: unknown } | null)?.token;
  } catch {
    return fallo('bad_json', 400);
  }
  const alta = await leeToken(secreto, token);
  if (!alta) return fallo('caducado', 410);

  const cache = (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;
  if (await recienHecho(cache, secreto, token)) return responde({ ok: true }, 201);
  if (!(await altaContacto({ claveApi, segmentos: { es, en } }, alta))) return fallo('lista', 502);
  await marcaHecho(cache, secreto, token);
  return responde({ ok: true }, 201);
};
