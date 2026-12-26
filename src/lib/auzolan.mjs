// Página «Auzolan»: ruta y enlaces de sus textos (src/data/auzolan.json). Los
// textos llevan marcas {A}…{/A} en vez de HTML para no repetir 22 veces cada URL.
export const RUTA_AUZOLAN = 'auzolan/';

/** Cambia las marcas por enlaces: A Auzolan, F feedback, R Resend, D su contrato de datos. */
export function conEnlaces(texto, locale) {
  const destinos = {
    A: `/${locale}/${RUTA_AUZOLAN}`,
    F: `/${locale}/feedback/`,
    R: 'https://resend.com/legal/privacy-policy',
    D: 'https://resend.com/legal/dpa',
  };
  return texto
    .replace(/\{([AFRD])\}/g, (_, k) => `<a href="${destinos[k]}"${destinos[k].startsWith('http') ? ' rel="noopener"' : ''}>`)
    .replace(/\{\/[AFRD]\}/g, '</a>');
}
