import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ProgressV1 } from './progress.ts';
import { decodeHash, exportHash } from './progress-hash.ts';
import { mergeProgress, sameProgress } from './progress-merge.ts';

// Dos «pestañas» de verdad: el mismo almacén cargado dos veces sobre un disco común.
class Disco {
  map = new Map<string, string>();
  lleno = false;
  alEscribir: (() => void) | null = null;
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) {
    // Casi lleno: cabe la prueba diminuta, no el progreso.
    if (this.lleno && v.length > 20) throw new Error('QuotaExceededError');
    const f = this.alEscribir; this.alEscribir = null; f?.();
    this.map.set(k, v);
  }
  removeItem(k: string) { this.map.delete(k); }
}
const disco = new Disco();
const pon = (n: string, value: unknown) => Object.defineProperty(globalThis, n, { value, configurable: true, writable: true });
pon('localStorage', disco);
pon('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
async function pestana(n: string) {
  const window = new EventTarget();
  pon('window', window);
  const s = (await import(`./progress.ts?${n}`)) as typeof import('./progress.ts');
  return { s, window, en: <T>(f: () => T): T => { pon('window', window); return f(); } };
}
const A = await pestana('a');
const B = await pestana('b');
const KEY = A.s.STORAGE_KEY;
const aviso = () => Object.assign(new Event('storage'), { key: KEY });
const guardado = (): ProgressV1 => JSON.parse(disco.map.get(KEY)!);

test('dos pestañas que guardan a la vez no se borran los ejercicios', () => {
  A.en(() => A.s.recordExerciseResult('l-a', 'e1', 100));
  B.en(() => B.s.recordExerciseResult('l-b', 'e1', 100));
  // B lee el disco, y antes de que escriba termina A: B la pisa sin haberla visto.
  disco.alEscribir = () => A.en(() => A.s.saveNow());
  B.en(() => B.s.saveNow());
  assert.deepEqual(Object.keys(guardado().lessons), ['l-b']);
  A.en(() => { A.window.dispatchEvent(aviso()); A.s.saveNow(); });
  assert.deepEqual(Object.keys(guardado().lessons).sort(), ['l-a', 'l-b']);
  // Y se acaba ahí: la otra ya lo tiene todo y no vuelve a escribir.
  const antes = disco.map.get(KEY);
  B.en(() => { B.window.dispatchEvent(aviso()); B.s.saveNow(); });
  assert.equal(disco.map.get(KEY), antes);
});

test('si el guardado no cabe se avisa, y se deja de avisar cuando cabe', () => {
  let avisos = 0;
  A.window.addEventListener(A.s.SAVED_EVENT, () => { avisos++; });
  A.en(() => {
    disco.lleno = true;
    assert.equal(A.s.isStorageAvailable(), true);
    A.s.recordLessonCompleted('l-c');
    assert.equal(A.s.saveNow(), false);
    assert.equal(A.s.hasUnsavedProgress(), true);
    A.s.saveNow();
    assert.equal(avisos, 1);
    disco.lleno = false;
    assert.equal(A.s.saveNow(), true);
    assert.equal(A.s.hasUnsavedProgress(), false);
    assert.equal(avisos, 2);
  });
  assert.ok(guardado().lessons['l-c']);
});

test('corregir un reloj adelantado no deshace un acierto', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 29, 13) });
  A.en(() => { A.s.recordExerciseResult('l-r', 'e1', 0, true); A.s.saveNow(); });
  t.mock.timers.setTime(Date.UTC(2026, 11, 29, 12));
  A.en(() => { A.s.recordExerciseResult('l-r', 'e1', 100, true); A.s.saveNow(); });
  const e = guardado().lessons['l-r'].exercises.e1;
  assert.deepEqual([e.lastScore, e.box], [100, 1]);
  assert.ok(e.due! > '2026-12-29');
});

test('sin deflate-raw el código sale sin comprimir, nunca vacío', async () => {
  const p = guardado();
  const C = globalThis.CompressionStream;
  pon('CompressionStream', class { constructor() { throw new TypeError('Unsupported compression format'); } });
  try {
    const h = await exportHash(p);
    assert.ok(h.startsWith('P0.') && h.length > 100);
    assert.deepEqual(await decodeHash(h), p);
  } finally { pon('CompressionStream', C); }
});

test('restaurar: un navegador sin deflate-raw abre igual un código comprimido', async () => {
  const window = A.window as unknown as Window;
  pon('window', window);
  await import('../lib/native-restore.ts');
  const p = guardado();
  const buena = await exportHash(p);
  assert.ok(buena.startsWith('P1.'));
  const D = globalThis.DecompressionStream;
  pon('DecompressionStream', class { constructor() { throw new TypeError('Unsupported compression format'); } });
  try {
    assert.deepEqual(await decodeHash(buena), p);
    assert.equal((await window.KaixoWeb!.merge(buena)).saved, true);
    // Uno estropeado o cortado no se arregla repitiendo.
    for (const mala of ['P0.xx', 'P1.xx', buena.slice(0, -40)]) {
      assert.equal(await decodeHash(mala), null);
      assert.equal((await window.KaixoWeb!.merge(mala)).saved, undefined);
    }
  } finally { pon('DecompressionStream', D); }
  assert.equal((await window.KaixoWeb!.merge('P1.xx')).saved, undefined);
});

test('reinstalar: la copia de ayer conserva su fecha y no se vuelve a subir', async () => {
  const window = A.window as unknown as Window;
  pon('window', window);
  const antes = disco.map.get(KEY)!;
  const ayer = '2026-12-01T10:00:00.000Z';
  const h = await exportHash({ ...guardado(), lastUpdated: ayer });
  disco.map.clear();
  await window.KaixoWeb!.merge(h);
  assert.equal(guardado().lastUpdated, ayer);
  disco.map.set(KEY, antes);
});

test('una copia con fecha futura se incorpora una vez y no pide otra', async () => {
  const window = A.window as unknown as Window;
  pon('window', window);
  const store = await import('./progress.ts'); // el que usa native-restore
  const futuro = new Date(Date.now() + 86_400_000).toISOString();
  const copia: ProgressV1 = { ...guardado(), lastUpdated: futuro };
  copia.lessons = { ...copia.lessons, 'l-otro': { status: 'completed', exercises: {} } };
  const h = await exportHash(copia);
  await window.KaixoWeb!.merge(h);
  // La copia ya lo tenía todo: misma fecha, nada nuevo que mandar.
  assert.equal(guardado().lastUpdated, futuro);
  await window.KaixoWeb!.merge(h);
  assert.equal(guardado().lastUpdated, futuro);
  // Y lo que se estudie después es más nuevo que ella, aunque el reloj diga otra cosa.
  store.recordLessonRead('l-nueva'); store.saveNow();
  assert.ok(guardado().lastUpdated > futuro);
  // Una copia a la que le falta algo de aquí sí es un guardado nuevo.
  const f = guardado().lastUpdated;
  await window.KaixoWeb!.merge(h);
  assert.ok(guardado().lastUpdated > f);
});

test('fusionar no deja una fecha anterior a la de aquí: la app descartaría el total por antiguo', async () => {
  const window = A.window as unknown as Window;
  pon('window', window);
  const store = await import('./progress.ts'); // el que usa native-restore
  const antes = disco.map.get(KEY)!;
  const p = (lastUpdated: string, ...ids: string[]): ProgressV1 => ({
    ...store.emptyProgress(), lastUpdated, lessons: Object.fromEntries(ids.map((id) => [id, { status: 'read', exercises: {} }])),
  });
  const aqui = p('2026-12-20T10:00:00.000Z', 'l-1');
  disco.map.set(KEY, JSON.stringify(aqui));
  // Se cambia la meta y, sin que dé tiempo a guardarla, se enciende la copia en la nube.
  store.setWeeklyGoal(5);
  const meta = store.getProgress().lastUpdated;
  for (const copia of [aqui, p('2026-12-20T11:00:00.000Z', 'l-1', 'l-2')]) await window.KaixoWeb!.merge(await exportHash(copia));
  assert.deepEqual(Object.keys(guardado().lessons), ['l-1', 'l-2']);
  assert.equal(guardado().preferences.weeklyGoalDays, 5);
  assert.ok(guardado().lastUpdated > meta);
  // Y repetirlo con el total ya no cambia nada: no se lo mandan sin parar.
  const total = guardado();
  await window.KaixoWeb!.merge(await exportHash(total));
  assert.equal(guardado().lastUpdated, total.lastUpdated);
  disco.map.set(KEY, antes);
});

test('dos copias antiguas sin actividad diaria: la racha junta los días de las dos', () => {
  const base = guardado();
  const lado = (current: number, lastStudiedDate: string): ProgressV1 => {
    const { activity: _a, ...p } = base;
    return { ...p, lessons: {}, streak: { current, longest: current, lastStudiedDate } };
  };
  const m = mergeProgress(lado(2, '2026-12-22'), lado(1, '2026-12-23'));
  assert.deepEqual([m.streak.current, m.streak.longest], [3, 3]);
  assert.equal('activity' in m, false);
});

test('sameProgress no mira el orden de las claves, ni fechas de guardado, ni preferencias', () => {
  const p = guardado();
  const q = { ...p, lastUpdated: 'x', preferences: { theme: 'dark' as const }, lessons: Object.fromEntries(Object.entries(p.lessons).reverse()) };
  assert.ok(sameProgress(p, q));
  q.lessons = { ...q.lessons, otra: { status: 'read', exercises: {} } };
  assert.ok(!sameProgress(p, q));
});

test('una lección terminada entre dos dispositivos queda completada, igual en los dos', () => {
  const index = { 'l-2d': { ex: ['e1', 'e2', 'e3'] }, 'l-media': { ex: ['e1', 'e2'] }, 'l-vacia': { ex: [] } };
  const ej = (at: string) => ({ attempts: 1, bestScore: 100, lastAttemptAt: at });
  const lado = (lessons: ProgressV1['lessons']): ProgressV1 => ({ ...A.s.emptyProgress(), lessons });
  const uno = lado({
    'l-2d': { status: 'read', exercises: { e1: ej('2026-12-28T10:00:00.000Z') } },
    'l-media': { status: 'read', exercises: { e1: ej('2026-12-28T10:00:00.000Z') } },
    'l-vacia': { status: 'read', exercises: {} },
  });
  const otro = lado({ 'l-2d': { status: 'read', exercises: { e2: ej('2026-12-29T09:00:00.000Z'), e3: ej('2026-12-28T12:00:00.000Z') } } });
  const cierra = (p: ProgressV1) => A.en(() => {
    disco.map.clear();
    A.s.setProgress(p);
    assert.equal(A.s.completeFinished(index), true);
    const fecha = A.s.getProgress().lastUpdated;
    assert.equal(A.s.completeFinished(index), false);
    assert.equal(A.s.getProgress().lastUpdated, fecha); // sin cambios, no hay otro guardado
    return A.s.getProgress();
  });
  const x = cierra(mergeProgress(uno, otro));
  const y = cierra(mergeProgress(otro, uno));
  assert.equal(x.lessons['l-2d'].status, 'completed');
  assert.equal(x.lessons['l-2d'].completedAt, '2026-12-29T09:00:00.000Z');
  assert.equal(x.lessons['l-media'].status, 'read');
  assert.equal(x.lessons['l-vacia'].status, 'read');
  assert.ok(sameProgress(x, y));
});
