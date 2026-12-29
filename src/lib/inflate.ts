/**
 * Descomprime «deflate» sin cabecera (RFC 1951), para los navegadores que no conocen
 * 'deflate-raw' (Chrome y WebView de la 80 a la 102): sin esto no podían abrir el código de
 * progreso hecho en otro dispositivo. Lanza si los datos están cortados o estropeados.
 */
const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

/** Código Huffman canónico: cuántos símbolos hay de cada longitud, y los símbolos en orden. */
interface Huffman { count: number[]; symbols: number[] }

function huffman(lengths: number[]): Huffman {
  const count = new Array<number>(16).fill(0);
  for (const l of lengths) count[l]++;
  count[0] = 0;
  const symbols: number[] = [];
  for (let l = 1; l < 16; l++) lengths.forEach((x, s) => { if (x === l) symbols.push(s); });
  return { count, symbols };
}

export function inflateRaw(src: Uint8Array): Uint8Array {
  const out: number[] = [];
  let pos = 0;
  let bit = 0;

  function bits(n: number): number {
    let v = 0;
    for (let i = 0; i < n; i++) {
      if (pos >= src.length) throw new Error('deflate: cortado');
      v |= ((src[pos] >> bit) & 1) << i;
      if (++bit === 8) { bit = 0; pos++; }
    }
    return v;
  }
  function symbol(h: Huffman): number {
    let code = 0, first = 0, index = 0;
    for (let l = 1; l < 16; l++) {
      code |= bits(1);
      const n = h.count[l];
      if (code - first < n) return h.symbols[index + code - first];
      index += n;
      first = (first + n) << 1;
      code <<= 1;
    }
    throw new Error('deflate: código imposible');
  }

  let last = 0;
  while (!last) {
    last = bits(1);
    const type = bits(2);
    if (type === 0) {
      if (bit) { bit = 0; pos++; }
      const n = bits(16);
      if ((n ^ 0xffff) !== bits(16) || pos + n > src.length) throw new Error('deflate: bloque estropeado');
      for (let i = 0; i < n; i++) out.push(src[pos++]);
      continue;
    }
    let literals: Huffman, distances: Huffman;
    if (type === 1) {
      literals = huffman(Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)));
      distances = huffman(new Array<number>(30).fill(5));
    } else if (type === 2) {
      const nLit = bits(5) + 257, nDist = bits(5) + 1, nCode = bits(4) + 4;
      const codes = new Array<number>(19).fill(0);
      for (let i = 0; i < nCode; i++) codes[ORDER[i]] = bits(3);
      const h = huffman(codes);
      const lengths: number[] = [];
      while (lengths.length < nLit + nDist) {
        const s = symbol(h);
        if (s < 16) { lengths.push(s); continue; }
        if (s === 16 && !lengths.length) throw new Error('deflate: repetición sin nada antes');
        const value = s === 16 ? lengths[lengths.length - 1] : 0;
        const times = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7);
        for (let i = 0; i < times; i++) lengths.push(value);
      }
      literals = huffman(lengths.slice(0, nLit));
      distances = huffman(lengths.slice(nLit, nLit + nDist));
    } else throw new Error('deflate: tipo de bloque desconocido');

    for (let s = symbol(literals); s !== 256; s = symbol(literals)) {
      if (s < 256) { out.push(s); continue; }
      const l = s - 257;
      if (l >= LEN_BASE.length) throw new Error('deflate: longitud imposible');
      const n = LEN_BASE[l] + bits(LEN_EXTRA[l]);
      const d = symbol(distances);
      const from = out.length - DIST_BASE[d] - bits(DIST_EXTRA[d]);
      if (!(from >= 0)) throw new Error('deflate: distancia imposible');
      for (let i = 0; i < n; i++) out.push(out[from + i]);
    }
  }
  return Uint8Array.from(out);
}
