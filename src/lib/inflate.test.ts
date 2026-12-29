import { test } from 'node:test';
import assert from 'node:assert/strict';
import { constants, deflateRawSync } from 'node:zlib';
import { inflateRaw } from './inflate.ts';

test('inflateRaw abre lo mismo que zlib, con cualquier tipo de bloque', () => {
  const texto = JSON.stringify(Array.from({ length: 4000 }, (_, i) => ({ [`a1-l${i % 97}`]: i * 7919, e: 'ñandú 💚' })));
  const ruido = Uint8Array.from({ length: 70_000 }, (_, i) => (Math.imul(i + 1, 2654435761) >>> 13) & 255);
  const casos: Uint8Array[] = [new Uint8Array(0), new TextEncoder().encode('a'), new Uint8Array(100_000), new TextEncoder().encode(texto), ruido];
  for (const datos of casos) {
    for (const o of [{ level: 0 }, { level: 1 }, { level: 9 }, { strategy: constants.Z_FIXED }, { strategy: constants.Z_HUFFMAN_ONLY }]) {
      assert.ok(Buffer.from(inflateRaw(new Uint8Array(deflateRawSync(datos, o)))).equals(Buffer.from(datos)));
    }
  }
});

test('inflateRaw con datos estropeados falla, sin colgarse', () => {
  const bien = new Uint8Array(deflateRawSync(Buffer.from('{"schemaVersion":1}'.repeat(200))));
  assert.throws(() => inflateRaw(bien.slice(0, bien.length >> 1)));
  assert.throws(() => inflateRaw(new Uint8Array(0)));
  assert.throws(() => inflateRaw(new Uint8Array([7, 255, 255])));
  for (let i = 0; i < 3000; i++) {
    const mal = bien.slice();
    mal[i % mal.length] ^= 1 + (i % 255);
    try { inflateRaw(mal); } catch { /* da igual, mientras acabe */ }
  }
});
