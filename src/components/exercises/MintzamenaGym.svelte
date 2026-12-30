<script lang="ts">
  // Ahoskera-gimnasioa (BETA) — mintzamena a coste CERO y privacidad total:
  // el reconocedor corre EN EL NAVEGADOR (transformers.js, WASM). El audio
  // del usuario JAMÁS sale de su dispositivo.
  //
  // Truco de hosting: CF Pages rechaza ficheros >25MB, así que el decoder
  // (30MB) viaja partido en dos .part; antes de arrancar el motor los
  // recomponemos y los sembramos en la Cache API bajo la URL exacta que
  // transformers.js pedirá — el motor los encuentra "descargados" y nunca
  // toca la red externa.
  //
  // El veredicto compara la transcripción con la frase OBJETIVO (sabemos qué
  // debe decir): palabras reconocidas, en positivo. No puntúa el examen.
  import { onDestroy, tick } from 'svelte';
  import audioManifest from '../../data/audio-eu.json';
  import { t, tf } from '../../i18n/ui';
  import type { LocaleCode } from '../../i18n/config';
  import { MODELO, Oreja, limpiaModelos, palabras, reconocido, veredicto } from '../../lib/gimnasio.mjs';

  export let locale: LocaleCode = 'es';

  const M = audioManifest as Record<string, string>;
  // whisper-tiny afinado en euskera (xezpeleta, Apache-2.0; ver LICENCIA.txt en su
  // carpeta). Sustituye al de zuazo con el mismo peso y la misma espera. Medido el
  // 24-dic-2026 con 200 frases al azar del banco, bien dichas: enteras por buenas,
  // del 45 al 73 %. Con hablantes nativos y frases más largas, del 11 al 33 %.
  const MODEL_BASE = `/models/${MODELO}`;
  const DECODER_URL = `${MODEL_BASE}/onnx/decoder_model_merged_uint8.onnx`;

  type Phase = 'idle' | 'loading' | 'ready' | 'recording' | 'thinking' | 'result' | 'error';
  // client:only → window existe en init
  let phase: Phase = 'idle';
  let loadMsg = '';
  let errMsg = '';
  let transcriber: any = null;

  // ── frases: 10 al azar del banco con audio de referencia ──
  // Solo frases que se pueden decir tal cual: fuera cifras, la X de comodín
  // (las claves del manifiesto van en minúsculas: «x euro balio du»,
  // «x-an jaio nintzen»), «→», «=», «/», puntos suspensivos, paréntesis y
  // morfemas sueltos («-(e)la»).
  const NOT_SPEAKABLE = /\d|(^|[^\p{L}])x(?!\p{L})|[→=()\/]|\.{3}|…|^-|-$/iu;
  const ALL = Object.keys(M).filter(
    (k) => k.split(' ').length >= 2 && k.length >= 8 && !k.startsWith('ls-') && !NOT_SPEAKABLE.test(k.trim()),
  );
  function pick10(): string[] {
    const a = [...ALL];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a.slice(0, 10);
  }
  let phrases = pick10();
  let idx = 0;
  $: target = phrases[idx];

  let heard = '';
  // Marcas de Unicode para que lo oído vaya de izquierda a derecha también en árabe.
  const aislado = (x: string) => String.fromCharCode(0x2066) + x + String.fromCharCode(0x2069);
  let hits: boolean[] = [];
  let refAudio: HTMLAudioElement | null = null;
  let myUrl: string | null = null;
  // Captura PCM cruda (nada de MediaRecorder: en iOS produce MP4 fragmentado
  // que decodeAudioData rechaza con EncodingError)
  let recCtx: AudioContext | null = null;
  let recStream: MediaStream | null = null;
  let recNode: AudioWorkletNode | ScriptProcessorNode | null = null;
  let recSrc: MediaStreamAudioSourceNode | null = null;
  let pcmChunks: Float32Array[] = [];
  // Cambia cada vez que se cierra el micrófono: lo que quedara a medias (el permiso,
  // la carga, el análisis) ve que ya no es su turno y no sigue.
  let turno = 0;
  // Decide sola cuándo ha terminado de hablar (lib/gimnasio.mjs).
  let oreja: Oreja | null = null;
  let nivel = 0;
  // Por si el micrófono deja de mandar audio (una llamada, el bloqueo): sin trozos,
  // la Oreja no puede cortar.
  let guardia: ReturnType<typeof setTimeout> | null = null;

  async function primeCache() {
    // transformers.js busca en SU caché ('transformers-cache') con la URL
    // ABSOLUTA como clave — sembrar exactamente ahí o el motor re-descarga
    // (y el decoder entero no existe como fichero: está partido).
    const cache = await caches.open('transformers-cache');
    const absUrl = new URL(DECODER_URL, location.origin).href;
    if (await cache.match(absUrl)) return;
    loadMsg = t(locale, 'gym.load.download');
    const parts = await Promise.all(
      [`${MODEL_BASE}/decoder_00.part`, `${MODEL_BASE}/decoder_01.part`].map(async (u) => {
        const r = await fetch(u);
        if (!r.ok) throw new Error(`fetch ${u}: ${r.status}`);
        return r.arrayBuffer();
      }),
    );
    const blob = new Blob(parts, { type: 'application/octet-stream' });
    const resp = new Response(blob, {
      status: 200,
      headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(blob.size) },
    });
    await cache.put(absUrl, resp.clone());
    await cache.put(DECODER_URL, resp);   // clave relativa también, por si acaso
  }

  async function initEngine() {
    phase = 'loading';
    errMsg = '';
    try {
      // El modelo anterior se borra ANTES de bajar el nuevo: que no ocupen los dos a la vez.
      await limpiaModelos(caches).catch(() => 0);
      await primeCache();
      loadMsg = t(locale, 'gym.load.start');
      const t2 = await import('@huggingface/transformers');
      // allowLocalModels arranca en false en algunos entornos (WKWebView de
      // la app iOS incluido): con remote también apagado, el motor no tiene
      // de dónde tirar — «both local and remote models are disabled».
      t2.env.allowLocalModels = true;
      t2.env.allowRemoteModels = false;
      t2.env.localModelPath = '/models';
      t2.env.useBrowserCache = true;
      // WASM siempre (la ruleta WebGPU rompía en headless/dispositivos raros)
      // y runtime ONNX auto-alojado: CERO peticiones a CDNs externos.
      // `wasm` es opcional en el tipo de env.backends.onnx (3.3.3 lo declara
      // Partial<Env>: en onnxruntime-node no existe); en el navegador siempre
      // está. Si faltara, antes reventaba con TypeError y caía en este mismo
      // catch: ahora cae con un mensaje que se entiende.
      const wasmFlags = t2.env.backends.onnx.wasm;
      if (!wasmFlags) throw new Error('onnxruntime: sin backend WASM');
      wasmFlags.wasmPaths = '/ort/';
      transcriber = await t2.pipeline('automatic-speech-recognition', MODELO, {
        dtype: { encoder_model: 'q8', decoder_model_merged: 'uint8' },
        device: 'wasm',
      });
      phase = 'ready';
      // Y la copia que haya hecho un service worker antiguo mientras se bajaba.
      void limpiaModelos(caches).catch(() => 0);
    } catch (e) {
      errMsg = `${e}`.slice(0, 200);
      phase = 'error';
    }
  }

  function playRef() {
    refAudio?.pause();
    refAudio = new Audio(`/audio/eu/${M[target]}`);
    refAudio.play().catch(() => {});
  }
  function playMine() {
    if (myUrl) new Audio(myUrl).play().catch(() => {});
  }

  const WORKLET_SRC = `class P extends AudioWorkletProcessor {
    process(inputs) { const c = inputs[0]?.[0]; if (c) this.port.postMessage(c.slice()); return true; }
  } registerProcessor('pcm-tap', P);`;

  async function startRec() {
    cierraMicro();
    const mio = turno;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (mio !== turno) { stream.getTracks().forEach((tr) => tr.stop()); return; }
      recStream = stream;
      recCtx = new AudioContext();               // rate nativo del dispositivo
      pcmChunks = [];
      oreja = new Oreja(target, recCtx.sampleRate);
      nivel = 0;
      const trozo = (c: Float32Array) => {
        if (!recCtx || !oreja) return;
        pcmChunks.push(c);
        const fin = oreja.oye(c);
        nivel = oreja.nivel;
        if (fin) stopRec();
      };
      recSrc = recCtx.createMediaStreamSource(recStream);
      try {
        const url = URL.createObjectURL(new Blob([WORKLET_SRC], { type: 'application/javascript' }));
        await recCtx.audioWorklet.addModule(url);
        URL.revokeObjectURL(url);
        if (mio !== turno) return;
        const node = new AudioWorkletNode(recCtx, 'pcm-tap');
        node.port.onmessage = (e) => trozo(e.data);
        recSrc.connect(node);
        recNode = node;
      } catch {
        if (mio !== turno) return;
        // Fallback: ScriptProcessor (viejuno pero universal)
        const sp = recCtx.createScriptProcessor(4096, 1, 1);
        sp.onaudioprocess = (e) => trozo(new Float32Array(e.inputBuffer.getChannelData(0)));
        recSrc.connect(sp);
        sp.connect(recCtx.destination);
        recNode = sp;
      }
      phase = 'recording';
      guardia = setTimeout(stopRec, (8 + oreja.tope) * 1000);
    } catch (e: any) {
      if (mio !== turno) return;
      cierraMicro();
      errMsg = e?.name === 'NotFoundError'
        ? t(locale, 'gym.err.mic.none')
        : t(locale, 'gym.err.mic.denied');
      phase = 'error';
    }
  }

  /** Cierra el micrófono. Siempre: al terminar, al cambiar de frase y al salir de la página. */
  function cierraMicro() {
    turno++;
    if (guardia) { clearTimeout(guardia); guardia = null; }
    try { recSrc?.disconnect(); recNode?.disconnect(); } catch {}
    recStream?.getTracks().forEach((tr) => tr.stop());
    void recCtx?.close().catch(() => {});
    recCtx = null; recNode = null; recSrc = null; recStream = null;
    nivel = 0;
  }

  /** Corta la grabación y la corrige. La llama la Oreja, o quien pulsa «Parar». */
  function stopRec() {
    if (!recCtx) return;
    const rate = recCtx.sampleRate;
    cierraMicro();
    const total = pcmChunks.reduce((a, c) => a + c.length, 0);
    const raw = new Float32Array(total);
    let off = 0;
    for (const c of pcmChunks) { raw.set(c, off); off += c.length; }
    pcmChunks = [];
    analyze(raw, rate);
  }

  function wavFromFloat32(raw: Float32Array, rate: number): Blob {
    const len = raw.length;
    const buf = new ArrayBuffer(44 + len * 2);
    const v = new DataView(buf);
    const ws = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); v.setUint32(4, 36 + len * 2, true); ws(8, 'WAVE'); ws(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true);
    v.setUint16(34, 16, true); ws(36, 'data'); v.setUint32(40, len * 2, true);
    for (let i = 0; i < len; i++) {
      const s = Math.max(-1, Math.min(1, raw[i]));
      v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Blob([buf], { type: 'audio/wav' });
  }

  // copyToChannel exige Float32Array<ArrayBuffer> (no admite SharedArrayBuffer):
  // lo que llega siempre nace de `new Float32Array(n)`, así que se declara tal cual.
  async function resampleTo16k(raw: Float32Array<ArrayBuffer>, rate: number): Promise<Float32Array> {
    if (rate === 16000) return raw;
    const off = new OfflineAudioContext(1, Math.ceil((raw.length * 16000) / rate), 16000);
    const b = off.createBuffer(1, raw.length, rate);
    b.copyToChannel(raw, 0);
    const src = off.createBufferSource();
    src.buffer = b;
    src.connect(off.destination);
    src.start();
    const rendered = await off.startRendering();
    return rendered.getChannelData(0);
  }

  /** Espera a que lo último que ha cambiado esté en pantalla (o 150 ms, si no se ve). */
  async function pintado() {
    await tick();
    await new Promise<void>((r) => {
      setTimeout(r, 150);
      requestAnimationFrame(() => setTimeout(r, 0));
    });
  }

  async function analyze(raw: Float32Array<ArrayBuffer>, rate: number) {
    phase = 'thinking';
    const mio = turno;
    if (myUrl) URL.revokeObjectURL(myUrl);
    myUrl = URL.createObjectURL(wavFromFloat32(raw, rate));
    try {
      if (raw.length < rate * 0.3) throw new Error(t(locale, 'gym.err.short'));
      const mono = await resampleTo16k(raw, rate);
      // El motor ocupa el hilo de la página: sin esperar a que se pinte «Analizando…»,
      // se seguiría viendo «Te escucho…» un par de segundos con la grabación ya cortada.
      await pintado();
      if (mio !== turno) return;
      // Sin voz no se analiza: el reconocedor se inventaría una frase.
      if (!oreja?.voz) {
        heard = '';
        hits = palabras(target).map(() => false);
        phase = 'result';
        return;
      }
      // Tope de texto: las frases son cortas y sin él, con ruido, no acaba nunca.
      const inicio = performance.now();
      const out = await transcriber(mono, { language: 'basque', task: 'transcribe', max_new_tokens: 60 });
      if (mio !== turno) return;
      ({ ok: hits, oido: heard } = reconocido(target, (out?.text ?? '').trim()));
      performance.measure('kaixo-gimnasio', { start: inicio });
      phase = 'result';
    } catch (e) {
      if (mio !== turno) return;
      errMsg = tf(locale, 'gym.err.analyze', `${e}`.slice(0, 120));
      phase = 'error';
    }
  }

  function next() {
    cierraMicro();
    idx = (idx + 1) % phrases.length;
    heard = ''; hits = []; myUrl = null;
    phase = 'ready';
  }
  function reshuffle() {
    cierraMicro();
    phrases = pick10(); idx = 0; heard = ''; hits = []; myUrl = null;
    phase = 'ready'; // también si estaba analizando: ese análisis ya no acaba y el botón se quedaría apagado
  }

  $: nOk = hits.filter(Boolean).length;
  $: verdict = hits.length === 0 ? '' : t(locale, `gym.v.${veredicto(hits)}`);

  onDestroy(() => { cierraMicro(); refAudio?.pause(); if (myUrl) URL.revokeObjectURL(myUrl); });
</script>

<div class="gym">
  <!-- Fuera de los {#if}: una región que aparece ya escrita no se anuncia. -->
  <p class="sr-only" role="status">{#if phase === 'result'}{tf(locale, 'gym.score', nOk, hits.length)} · {verdict} {#if heard}{tf(locale, 'gym.heard', aislado(heard))}{/if}{/if}</p>
  {#if phase === 'idle'}
    <div class="card intro">
      <p>{t(locale, 'gym.how')}</p>
      <p class="fine">{t(locale, 'gym.first')}</p>
      <button class="btn btn-primary" on:click={initEngine}>🚀 {t(locale, 'gym.start')}</button>
    </div>
  {:else if phase === 'loading'}
    <div class="card"><p class="pulse">⏳ {loadMsg}</p></div>
  {:else if phase === 'error'}
    <div class="card">
      <p>😕 {errMsg}</p>
      <p class="fine">{t(locale, 'gym.mirror')}</p>
      <button class="btn btn-secondary" on:click={initEngine}>{t(locale, 'gym.retry')}</button>
    </div>
  {:else}
    <div class="card">
      <p class="counter">{tf(locale, 'gym.counter', idx + 1, phrases.length)}</p>
      <p class="phrase"><bdi dir="ltr">{target}</bdi></p>
      <div class="row">
        <button class="btn btn-secondary" on:click={playRef}>🔊 {t(locale, 'gym.ref')}</button>
        {#if phase === 'ready' || phase === 'result'}
          <button class="btn btn-primary" on:click={startRec}>🎙️ {phase === 'result' ? t(locale, 'gym.again') : t(locale, 'gym.rec')}</button>
        {:else if phase === 'recording'}
          <button class="btn btn-primary" on:click={stopRec}>⏹ {t(locale, 'gym.stop')}</button>
        {:else}
          <button class="btn btn-primary" disabled>🧠 {t(locale, 'gym.analyzing')}</button>
        {/if}
        {#if myUrl && phase === 'result'}
          <button class="btn btn-secondary" on:click={playMine}>▶ {t(locale, 'gym.mine')}</button>
        {/if}
      </div>

      {#if phase === 'recording'}
        <div class="escucha" role="status">
          <span class="nivel" aria-hidden="true"><span style={`transform: scaleX(${Math.max(0.03, nivel)})`}></span></span>
          <span>{t(locale, 'gym.listening')}</span>
        </div>
      {/if}

      {#if phase === 'result'}
        <div class="result">
          <p class="words"><bdi dir="ltr">
            {#each target.split(/\s+/) as w, i}
              <span class:ok={hits[i]} class:ko={!hits[i]}>{w}</span>
            {/each}
          </bdi></p>
          <p class="score">{tf(locale, 'gym.score', nOk, hits.length)} · {verdict}</p>
          {#if heard}<p class="heard">{tf(locale, 'gym.heard', aislado(heard))}</p>{/if}
          {#if nOk < hits.length}<p class="fine">{t(locale, 'gym.v.note')}</p>{/if}
        </div>
      {/if}
    </div>
    <div class="row foot">
      <button class="btn btn-secondary" on:click={next}>{t(locale, 'gym.next')}</button>
      <button class="btn btn-secondary" on:click={reshuffle}>🎲 {t(locale, 'gym.reshuffle')}</button>
    </div>
  {/if}
</div>

<style>
  .gym { display: grid; gap: var(--s-4); }
  .card {
    border: 1px solid var(--c-border); border-radius: var(--r-lg);
    padding: var(--s-5); display: grid; gap: var(--s-3); background: var(--c-bg-alt);
  }
  .intro p { margin: 0; line-height: 1.6; }
  .fine { color: var(--c-text-muted); font-size: 0.9rem; }
  .pulse { animation: pulse 1.4s ease-in-out infinite; }
  @keyframes pulse { 50% { opacity: 0.55; } }
  @media (prefers-reduced-motion: reduce) { .pulse { animation: none; } }
  .counter { color: var(--c-text-muted); font-size: 0.85rem; margin: 0; }
  .phrase { font-size: 1.5rem; font-weight: 700; margin: 0; }
  .row { display: flex; gap: var(--s-3); flex-wrap: wrap; align-items: center; }
  .row.foot { justify-content: space-between; }
  .escucha { display: grid; gap: var(--s-2); color: var(--c-text-muted); font-size: 0.95rem; }
  .nivel { display: block; block-size: 8px; border-radius: var(--r-pill); background: var(--c-border); overflow: hidden; }
  .nivel > span { display: block; block-size: 100%; border-radius: inherit; background: var(--c-green-strong); transform-origin: left; transition: transform 80ms linear; }
  :global([dir='rtl']) .nivel > span { transform-origin: right; }
  .result { display: grid; gap: var(--s-2); }
  .words { font-size: 1.2rem; font-weight: 700; margin: 0; }
  .words bdi { display: flex; gap: var(--s-2); flex-wrap: wrap; }
  :global([dir='rtl']) .words bdi { justify-content: flex-end; }
  .words .ok { color: var(--c-green-strong); }
  /* Sin rojo: puede ser el reconocedor el que no ha entendido. */
  .words .ko { color: var(--c-text-muted); text-decoration: underline dashed; text-underline-offset: 0.25em; }
  .score { margin: 0; }
  .heard { color: var(--c-text-muted); font-style: italic; font-size: 0.9rem; margin: 0; }
</style>
