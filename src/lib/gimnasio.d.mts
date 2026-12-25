export declare const MODELO: string;
export declare function limpiaModelos(caches: CacheStorage, actual?: string): Promise<number>;
export declare function duracionEsperada(frase: string): number;
export declare class Oreja {
  constructor(frase: string, hz: number);
  voz: boolean;
  nivel: number;
  tope: number;
  oye(trozo: Float32Array): 'fin' | 'nada' | 'tope' | null;
}
export declare function palabras(texto: string | null | undefined): string[];
export declare function comoSuena(w: string): string;
export declare function entendidas(objetivo: string, oido: string): boolean[];
export declare function veredicto(ok: boolean[]): 'all' | 'most' | 'some' | 'none';
export declare function parecido(objetivo: string, oido: string): boolean;
export declare function reconocido(objetivo: string, oido: string): { ok: boolean[]; oido: string };
