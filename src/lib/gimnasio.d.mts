export declare const MODELO: string;
export declare function limpiaModelos(caches: CacheStorage, actual?: string): Promise<number>;
export declare function hayVoz(muestras: Float32Array, minimo?: number): boolean;
export declare function palabras(texto: string | null | undefined): string[];
export declare function comoSuena(w: string): string;
export declare function entendidas(objetivo: string, oido: string): boolean[];
export declare function veredicto(ok: boolean[]): 'all' | 'most' | 'some' | 'none';
