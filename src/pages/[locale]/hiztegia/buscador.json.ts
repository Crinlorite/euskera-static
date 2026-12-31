import type { APIRoute } from 'astro';
import indice from '../../../data/buscador-es.json';
import { LOCALE_ENTRADAS } from '../../../lib/hiztegia';

// Palabras y frases de A1 y A2 con su lección (scripts/extraer_hiztegia.mjs). Se descarga una vez, al usar el buscador.
export const getStaticPaths = () => [{ params: { locale: LOCALE_ENTRADAS } }];

export const GET: APIRoute = () =>
  new Response(JSON.stringify(indice), { headers: { 'Content-Type': 'application/json' } });
