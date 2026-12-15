# WaveLoop — Especificación técnica y plan de construcción

> Reproductor A/B para practicar música: bucles precisos al milisegundo, bajada de velocidad progresiva sin perder el tono, cambio opcional de afinación de referencia (440 Hz → 432, 442…) y una forma de onda con zoom fluido. PWA instalable, offline, mismo código en todas las plataformas.

Versión del documento: 1.7 · 2026-12-15

---

## 0. Índice

1. Objetivo y principios
2. Alcance de la v1
3. Stack y decisiones
4. Arquitectura general
5. Motor de audio (en detalle)
6. Forma de onda, zoom y regla de tiempo (en detalle)
7. Interfaz: pantallas, secciones y sistema de diseño
8. Datos y persistencia
9. PWA y despliegue
10. Estructura del proyecto y APIs internas
11. Plan de trabajo por fases
12. Pruebas, rendimiento y matriz de dispositivos
13. Riesgos y mitigaciones
14. Decisiones abiertas
15. Después de la v1

---

## 1. Objetivo y principios

**Objetivo:** que un músico cargue una canción, marque un trozo, lo baje de velocidad y lo repita hasta sacarlo. Sin fricción, sin menús enterrados, sin saltos raros en el bucle.

**Principios de producto**

- **El bucle es sagrado.** El salto de B a A tiene que ser exacto (precisión de muestra) y sin clics.
- **La velocidad no cambia el tono.** Nunca. Bajar al 50 % suena más lento, no más grave.
- **La afinación es aparte y opcional.** Se puede llevar la canción de La 440 Hz a otra referencia (432, 442…) sin cambiar el tempo.
- **Todo lo que se toca responde al instante.** Nada de esperas de 250 ms, nada de animaciones que bloqueen.
- **Interfaz limpia y seccionada.** Cada panel hace una cosa. Lo avanzado se pliega. Líneas claras, un solo color de acento, números tabulares.
- **Movimiento suave, no decorativo.** Zoom, desplazamiento, cambio de escala de la regla y seguimiento del cabezal se animan siempre; todo con `prefers-reduced-motion` respetado.
- **Funciona sin red.** Las canciones viven en el dispositivo.

**Principios técnicos**

- El motor de audio es una clase TypeScript **sin dependencias de Vue**. Se puede probar en una página HTML pelada.
- La UI nunca toca el `AudioContext` directamente: habla con el motor a través de una API pequeña y tipada.
- El hilo principal solo pinta y gestiona eventos. Decodificar, calcular picos y reproducir ocurren fuera de él.
- Primero medir, luego optimizar: cada fase tiene criterios de aceptación medibles.

---

## 2. Alcance de la v1

**Dentro**

- Importar archivos de audio locales (mp3, m4a/aac, wav, flac, ogg según soporte del navegador).
- Biblioteca de canciones persistente (IndexedDB).
- Reproducción con bucle A/B exacto, activable/desactivable.
- **Varios bucles con nombre por canción.** A y B son la selección de trabajo. «Nuevo bucle» pide un nombre y guarda A y B **tal como están**. Tocar un bucle de la lista lo carga en A y B y lo deja activo; suena uno cada vez. Mover A/B **nunca** cambia un bucle guardado por sí solo: aparece «Has movido A o B» con **Guardar cambios** y **Deshacer**. Si cambias de bucle con cambios sin guardar, se pide confirmación. La selección (aunque no esté guardada) se recuerda al volver a abrir la canción.
- **Modo entrenar:** empieza a X %, sube Y % cada N repeticiones del bucle hasta el objetivo (100 % por defecto). El cambio de velocidad entra justo en el salto de B a A.
- **Exportar e importar los bucles de una canción** (archivo `.waveloop.json`).
- Velocidad 25 %–150 % sin cambio de tono, pensada para **bajar progresivamente**: pasos directos 100 · 90 · 80 · 70 · 60 · 50 %, botones −5/−1/+1/+5 % y deslizador.
- Afinación de referencia opcional: La de origen (440 Hz por defecto) → La de destino (p. ej. 432, 442, 444 Hz), con el tempo intacto.
- **Una sola forma de onda** (la canción sea mono o estéreo) con zoom continuo, minimapa y regla de tiempo adaptativa.
- Bucle definido con **dos selectores A/B** que se arrastran por la onda; su precisión crece con el zoom.
- Estado por canción recordado (bucles, velocidad, afinación, última posición, zoom).
- PWA instalable, offline completo, desplegada en Cloudflare Pages.
- Atajos de teclado en escritorio.
- Controles en pantalla de bloqueo / notificación (Media Session API). Es barato y suma mucho.

**Fuera (de momento)**

- Pedal Bluetooth (aunque los atajos de teclado dejan el terreno preparado: los pedales envían teclas).
- Cuenta atrás y metrónomo → v1.1.
- Tiendas (Capacitor) → cuando haya usuarios que lo pidan.
- Sincronización en la nube, cuentas, compartir bucles.
- Detección de BPM/acordes.
- Transposición por semitonos (subir/bajar la canción de tonalidad): fuera de la v1; solo afinación de referencia en Hz.

---

## 3. Stack y decisiones

| Capa | Elección | Por qué |
|---|---|---|
| UI | **Vue 3 + TypeScript + Vite** | Lo dominas; Composition API encaja con un motor reactivo externo. |
| Estado | **Pinia** | Stores pequeños y tipados: `library`, `player`, `ui`. |
| Estilos | **CSS propio con design tokens** (custom properties) + scoped styles, **iconos Lucide** y **Archivo** variable autoalojada. Sin framework CSS. | Control total de la suavidad y de los detalles; la app tiene pocas pantallas y un lenguaje visual muy concreto. |
| Motor de tiempo/tono | **`signalsmith-stretch`** (WASM + AudioWorklet, paquete oficial) | Calidad polifónica muy superior a SoundTouch a velocidades bajas. Trae bucle (`loopStart/loopEnd`), seek (`input`), `rate` (con el tono intacto), `semitones` (para la afinación de referencia) e `inputTime` dentro del worklet. |
| Forma de onda | **Canvas 2D propio** con pirámide de picos | WaveSurfer añade peso y una capa de abstracción que luego hay que puentear; un render propio da zoom infinito y 60 fps sin pelear. |
| Picos y decodificación pesada | **Web Worker** (`peaks.worker.ts`) | Calcular la pirámide de picos fuera del hilo principal. |
| Persistencia | **IndexedDB** vía `idb` | Blobs de audio + metadatos + bucles. Simple y soportado en Safari. |
| PWA | **`vite-plugin-pwa`** (Workbox, `generateSW`) | App shell precacheado, actualización con aviso. |
| Tests | **Vitest** (lógica) + checklist manual del motor en dispositivos | La matemática del viewport, la regla y los picos se prueban en unidad; el audio se prueba con oído y con mediciones. |
| Hosting | **Cloudflare Pages** | Ya lo usas; headers de caché vía `_headers`. |

**Decisiones que descartamos y por qué**

- `<audio>` + `playbackRate`: el bucle depende de `timeupdate` (~250 ms) y `preservesPitch` suena mal a 50 %.
- `AudioBufferSourceNode` + `loopStart/loopEnd`: bucle perfecto pero la velocidad cambia el tono.
- Worklet propio + Signalsmith en modo "procesador": más control pero más código; el nodo oficial ya hace bucle y seek en dominio de entrada, que es justo lo que necesitamos. Se mantiene como plan B (ver §13).
- `SharedArrayBuffer` para el cabezal: exige COOP/COEP (aislamiento de origen) y complica iOS. Usamos `inputTime` + extrapolación con `currentTime` (ver §5.6).

---

## 4. Arquitectura general

```
┌─────────────────────────────── Hilo principal ───────────────────────────────┐
│                                                                               │
│  Vue (vistas, componentes)                                                    │
│      │  props/eventos                                                         │
│  Pinia stores: library · player · ui                                          │
│      │  llamadas tipadas              │  lecturas reactivas                   │
│  ┌─────────────────────────────┐   ┌──────────────────────────────────────┐  │
│  │ AudioEngine (clase TS)      │   │ Waveform (canvas)                    │  │
│  │  load / play / pause / seek │   │  Viewport · PeaksPyramid · Ruler     │  │
│  │  setLoop / setRate / setSt  │   │  Renderer (2 capas) · Gestures       │  │
│  │  clock → position()         │   │  Overview (minimapa)                 │  │
│  └──────┬─────────────┬────────┘   └──────────────────────────────────────┘  │
│         │             │                                                       │
│   decodeAudioData   postMessage                                               │
└─────────┼─────────────┼───────────────────────────────────────────────────────┘
          │             │
   ┌──────▼──────┐  ┌───▼──────────────────────────┐   ┌──────────────────────┐
   │ peaks.worker│  │ AudioWorklet: Signalsmith     │   │ IndexedDB (idb)      │
   │ pirámide de │  │ Stretch (WASM)                │   │ songs · files · loops│
   │ min/max     │  │ buffers + loop + rate + pitch │   │ songState · settings │
   └─────────────┘  └───────────────┬──────────────┘   └──────────────────────┘
                                    │
                          GainNode → destination
```

**Flujo de carga de una canción**

1. `File` → `ArrayBuffer`.
2. `audioContext.decodeAudioData` → `AudioBuffer` (remuestreado automáticamente a la frecuencia del contexto).
3. Se copian los canales a `Float32Array` (estéreo) y se genera una **mezcla mono** (`Float32Array`) para render y ajuste a cruces por cero.
4. La mezcla mono se **transfiere** al worker de picos, que devuelve la pirámide (transferible) y el mono de vuelta.
5. Los canales estéreo se pasan al nodo Signalsmith con `addBuffers`.
6. El motor pasa a `ready`; la UI pinta la onda con la pirámide; se restaura el estado guardado de la canción.

Mientras decodifica, la UI ya muestra el **minimapa** con los picos de resumen guardados en IndexedDB la primera vez que se importó (2 000 bins), así la pantalla no está vacía ni un segundo.

---

## 5. Motor de audio (en detalle)

### 5.1 Ciclo de vida del `AudioContext`

- Se crea **una sola vez**, en el primer gesto del usuario (tap en play o al importar). `latencyHint: 'interactive'`.
- No se fija `sampleRate`: se usa el del dispositivo (44.1 k o 48 k). `decodeAudioData` remuestrea por nosotros.
- `onstatechange` → el store refleja `suspended/running/interrupted` (iOS pone `interrupted` con una llamada). Al volver a primer plano, si el usuario estaba reproduciendo, se intenta `resume()`.
- Un `GainNode` maestro (volumen) entre el nodo Signalsmith y `destination`. Opcional: `DynamicsCompressorNode` suave como limitador de seguridad (algunos picos pueden crecer ligeramente al procesar).

### 5.2 Nodo Signalsmith

```ts
const stretch = await SignalsmithStretch(ctx, { numberOfInputs: 0, outputChannelCount: [2] });
stretch.configure({ blockMs: 100, intervalMs: 25, splitComputation: true });
stretch.connect(gain).connect(ctx.destination);
await stretch.addBuffers([left, right]);
```

- `configure`: `blockMs` 100 es un buen compromiso calidad/latencia para música polifónica. Perfil "ligero" (`preset: 'cheaper'`) seleccionable en Ajustes para móviles flojos.
- `splitComputation: true` reparte el cálculo y evita picos de CPU (menos riesgo de cortes en Android).
- Latencia del nodo: `stretch.latency()`. Se guarda como `engineLatency` y se usa en todas las programaciones y en la compensación visual del cabezal.

### 5.3 Modelo de estado

```
idle ──load()──▶ loading ──ok──▶ ready ◀──pause()── playing
                    │                 └──play()────▶ ▲
                    └──error──▶ error               (seek, setLoop, setRate, setTuning
                                                     funcionan en ready y en playing)
```

El motor emite eventos: `statechange`, `loaded`, `position` (solo si alguien se suscribe), `loopjump` (opcional, para feedback visual), `error`.

### 5.4 API pública del motor

```ts
interface AudioEngine {
  readonly state: EngineState;
  readonly duration: number;          // segundos (tras load)
  readonly sampleRate: number;
  readonly latency: number;           // segundos

  load(file: Blob): Promise<LoadedSong>;   // devuelve mono + pirámide para la UI
  unload(): void;

  play(from?: number): void;
  pause(): void;
  togglePlay(): void;
  seek(seconds: number): void;        // funciona reproduciendo o en pausa

  setLoop(a: number, b: number): void;       // segundos, a < b
  setLoopEnabled(enabled: boolean): void;
  setRate(rate: number): void;               // 0.25–2.0
  setTuning(fromHz: number, toHz: number): void; // afinación de referencia; no toca el tempo
  setVolume(v: number): void;                // 0–1

  position(): number;                 // posición de salida compensada, para pintar
  on(event, handler): () => void;
}
```

Toda mutación se traduce en **una** llamada a `stretch.schedule({...})`, siempre con `output: ctx.currentTime + latency + margen(5 ms)` para que el cambio sea limpio y no "suavizado" por el nodo al ir con retraso.

### 5.5 Bucle A/B

- Se pasa al nodo con `schedule({ loopStart: a, loopEnd: b })`. Desactivar = `loopStart === loopEnd`. El salto ocurre en el dominio de entrada, dentro del worklet, muestra a muestra: **no hay jitter** por el hilo principal.
- **Longitud mínima:** 50 ms. La UI no permite acercar A y B más que eso.
- **Clics en el salto:** dos defensas.
  1. **Ajuste a cruce por cero** (activado por defecto, desactivable): al soltar un marcador, se busca el cruce por cero más cercano en la mezcla mono dentro de ±5 ms y se ajusta ahí. Es exactamente para lo que guardamos la copia mono.
  2. El propio stretcher trabaja por bloques solapados, lo que suaviza el resto de la discontinuidad.
  Si en pruebas aún se oye un clic con material muy denso, plan B: micro-crossfade de 3–5 ms en un worklet propio (ver §13).
- Cuando el usuario mueve un marcador **durante** la reproducción, se reprograma el bucle con un pequeño *debounce* (≈30 ms) para no saturar de mensajes el worklet; al soltar se envía el valor final sin debounce.
- Si el cabezal queda fuera de [A, B] al activar el bucle, se salta a A.

### 5.6 Reloj y posición del cabezal

El nodo expone `inputTime` (posición en el buffer de entrada) actualizado por `setUpdateInterval`. Nosotros:

- `stretch.setUpdateInterval(0.02, () => { lastInput = stretch.inputTime; lastCtx = ctx.currentTime; })`.
- `position()` extrapola en cada frame: `pos = lastInput + (ctx.currentTime − lastCtx) · rate`, se envuelve dentro de [A, B) si el bucle está activo y se resta la latencia (`− latency · rate`) para que lo que se **ve** coincida con lo que se **oye**.
- La extrapolación da un cabezal a 60 fps perfectamente liso aunque los datos reales lleguen cada 20 ms. Al recibir un dato nuevo, si la diferencia con el extrapolado supera 10 ms, se corrige con un pequeño *lerp* en 2–3 frames, nunca con un salto visible (salvo seek o salto de bucle, que sí son saltos).

**Reloj suavizado (implementado).** `currentTime` avanza a saltos (bloques de audio), lo que hacía temblar la onda al seguir al cabezal. El motor usa `getOutputTimestamp()` (o `currentTime − outputLatency`) extrapolado con `performance.now()`. El error se corrige poco a poco (6 % por lectura y salto directo si supera 40 ms) y el reloj nunca retrocede. La vista pide la posición con el `timestamp` del `requestAnimationFrame`, así que el movimiento sigue exactamente el ritmo de la pantalla. Medido: desviación máxima de 0,003 px por frame.

**Saltos del bucle y entrenar.** Mientras suena con el bucle activo, el motor calcula con su modelo de segmentos el instante exacto del próximo salto B→A. Unos 0,15 s antes lo anuncia (`onBeforeWrap`), para poder programar en ese instante un cambio (`setRateAt`), y justo después avisa de la repetición completada (`onWrap`). El cambio programado solo se da por hecho si el salto ocurre; cualquier acción manual (mover A/B, pausar, cambiar la velocidad) lo cancela.

### 5.7 Velocidad progresiva y afinación

**Velocidad (el tono nunca cambia por bajar la velocidad)**

- Pensada para practicar bajando poco a poco: **pasos directos 100 · 90 · 80 · 70 · 60 · 50 %** (un toque cada uno), botones **−5 / −1 / +1 / +5 %** con pulsación mantenida y un deslizador de 25 % a 150 % para el resto. El valor grande (p. ej. "80 %") es tocable para teclearlo.
- Internamente `rate = pct / 100`. Signalsmith estira el tiempo conservando la altura: al 60 % la canción suena igual de afinada, solo más lenta.
- Cambiar la velocidad en marcha se programa con `output` adelantado; el nodo hace la transición limpia, sin cortes ni saltos de posición.
- Atajos: `[` / `]` −/+1 %, `Shift+[` / `Shift+]` −/+5 %, `0` vuelve al 100 %.

**Afinación de referencia (opcional, no cambia el tempo)**

- Dos valores: **La de origen** (cómo está afinada la grabación, 440 Hz por defecto) y **La de destino** (a qué quieres oírla). Presets de destino: 432 · 440 · 442 · 444 Hz; ajuste ±1 Hz y ±0.1 Hz; rango 400–480 Hz.
- Conversión: `semitones = 12 · log2(destino / origen)`. Se muestra también en cents (p. ej. 440 → 432 = −31.8 cents).
- Es independiente de la velocidad: se puede bajar al 70 % y a la vez escuchar en 442 Hz.
- `tonalityHz` por defecto (8000) y `formantCompensation` desactivado: es lo que mejor conserva el timbre de instrumentos en desplazamientos tan pequeños.
- Un botón "Original" devuelve destino = origen (0 cents).

### 5.7b Calidad en bucle: tres voces (implementado)

El problema era que, en bucle, todo pasaba por el estirador en tiempo real: algo de emborronado incluso al 100 %, CPU constante (posibles microcortes en móvil) y un empalme B→A procesado en cada vuelta. Ahora el motor reparte la reproducción entre tres voces, todas siguiendo el mismo modelo de tiempo (el cabezal cuadra con el audio a ~3 ms):

| Situación | Voz | Calidad / coste |
|---|---|---|
| 100 % y sin cambio de afinación, sin bucle | **Audio original** (`AudioBufferSourceNode`) | Idéntico al archivo, CPU ≈ 0 |
| Bucle activo y ya preparado | **Bucle precalculado** en bucle nativo | Sin cortes, exacto a la muestra, CPU ≈ 0 |
| Resto (o mientras se prepara el bucle) | **Estirador en tiempo real** (preset `default`) | Como antes |

**Cómo se prepara el bucle** (`src/engine/loopRender.ts`):

- **Al 100 %:** se copia A–B del original y se funde el final (6 ms, potencia constante) con el audio real de justo antes de A. Es instantáneo; mientras arrastras A/B suena el bucle nativo del navegador y el fundido se monta al soltar (120 ms).
- **Con velocidad o afinación:** se procesa en un `OfflineAudioContext` (su propio hilo, no bloquea la interfaz) con el **mismo mecanismo de bucle del estirador** que en tiempo real: al llegar a B salta a A leyendo el audio real de alrededor. Se graba una vuelta completa **empezando en la mitad del bucle**, de modo que el corte del búfer cae en una zona continua. Allí se busca, a ±12 ms, el punto de mayor correlación de fase, se funde 20 ms en lineal y se rota el búfer para que empiece en A. La duración real del búfer (±12 ms respecto a B) la usa el modelo de tiempo, así que el cabezal no se descuadra vuelta a vuelta.
- Las voces cambian con fundidos de 5 ms. Si el bucle termina de prepararse mientras suena el estirador, se pasa a él sin alterar los cambios ya programados.
- Caché de los últimos 6 bucles. En el **modo entrenar** se prepara de antemano el bucle a la siguiente velocidad, así cada subida entra ya sobre el búfer limpio.

**Medido** (grabando la salida real, tono puro de 440 Hz, bucle de 1,0137 s que no coincide con el periodo):

| | Pureza mediana | Peor ventana (empalme) |
|---|---|---|
| Antes, 100 % (estirador) | 51,5 dB | 51,3 dB |
| Ahora, 100 % (original + fundido) | 71,9 dB | 48,3 dB |
| Antes, 70 % (estirador en bucle) | 49,9 dB | 49,5 dB |
| Ahora, 70 % (precalculado) | 50,0 dB | 49,6 dB |

Un bucle de 10 s al 60 % se prepara en ~0,9 s en escritorio, sin tareas largas en el hilo principal. Coste en memoria: además de los datos del estirador, se conserva el `AudioBuffer` decodificado (para la voz original y para preparar bucles).

### 5.8 Memoria

Canción de 5 min, estéreo, 48 kHz:

| Dato | Tamaño | Dónde vive |
|---|---|---|
| Buffers estéreo Float32 | ≈ 115 MB | Worklet (Signalsmith). Tras `addBuffers`, el hilo principal suelta sus referencias. |
| Mezcla mono Float32 | ≈ 58 MB | Hilo principal (render a zoom profundo + cruces por cero). |
| Pirámide de picos Int8 min/max | < 3 MB | Hilo principal. |
| Blob original | tamaño del archivo | IndexedDB. |

- Se **descarga la canción anterior** (`unload` → `dropBuffers()`) antes de cargar otra; nunca hay dos en memoria.
- Aviso al importar archivos > 20 min; límite duro configurable (por defecto 45 min) para no reventar Safari iOS.
- Si falta memoria en un móvil muy justo, opción "Modo ligero": el mono se decima a 1/4 (bastante para pintar y para cruces por cero con precisión de 0.1 ms).

### 5.9 Media Session

`navigator.mediaSession.metadata` (título, "WaveLoop") y handlers `play/pause/seekbackward/seekforward` → controles en pantalla de bloqueo y auriculares. Cero coste, mucha sensación de app de verdad.

---

## 6. Forma de onda, zoom y regla de tiempo (en detalle)

### 6.1 Pirámide de picos

Generada en el worker a partir de la mezcla mono.

- Niveles con tamaño de bin en potencias de 2: **32, 64, 128, …, 65 536 muestras**.
- Cada bin guarda `min` y `max` como `Int8` (−127…127) → 2 bytes por bin. Precisión visual sobrada y cuatro veces menos memoria que Float32.
- Opcional por nivel: `rms` Int8 para un relleno interior más suave (da "cuerpo" a la onda a zoom medio). Se incluye en los niveles ≥ 256.
- Por debajo de 32 muestras/px se pinta **directamente desde el mono** (línea entre muestras, puntos a partir de 4 px/muestra). Esto da la sensación de "zoom infinito" sin pirámide extra.
- Los 2 000 bins de resumen para el minimapa se derivan del nivel más grueso y se guardan en IndexedDB al importar.

### 6.2 Modelo de viewport

```ts
interface Viewport { start: number; pxPerSec: number; }   // start en segundos
// derivados: end = start + width/pxPerSec ; samplesPerPx = sampleRate/pxPerSec
```

- **Zoom mínimo:** la canción entera cabe en el ancho (con 2 % de margen).
- **Zoom máximo:** 1 ms = 60 px (`pxPerSec = 60 000`). A ese nivel se ven muestras individuales y se coloca un marcador con precisión de 0.02 ms.
- **Zoom objetivo vs. zoom actual.** Toda interacción modifica `target`. En cada `requestAnimationFrame`, `current` se acerca a `target` con suavizado exponencial independiente del framerate:
  `k = 1 − exp(−dt / τ)`, `τ = 90 ms` para zoom/pan interactivo, `τ = 180 ms` para transiciones programáticas (zoom al bucle, "ajustar a canción"). El zoom se interpola en **log(pxPerSec)** para que la sensación sea lineal.
- **Anclaje:** el zoom siempre se hace alrededor de un punto fijo (cursor, centro del pellizco o cabezal), resolviendo `start` para que ese tiempo quede en el mismo píxel.
- Límites con **resistencia elástica** al pasarse (como el scroll nativo) y retorno animado.

### 6.3 Gestos y controles

| Acción | Escritorio | Táctil |
|---|---|---|
| Zoom | rueda con Ctrl/⌘, pellizco de trackpad, botones ± | pellizco con dos dedos |
| Desplazar | arrastrar con rueda horizontal / Shift+rueda / arrastre con botón central o en la regla | arrastre con un dedo sobre la regla o con dos dedos sobre la onda |
| Seek | clic en la onda | tap en la onda |
| Mover A/B | arrastrar el selector (asa de 24 px + línea) | arrastrar el selector (asa de 44 px) |
| Mover el bucle entero | arrastrar la franja entre A y B por la parte superior | igual |
| Ajustar al bucle | botón "⤢ bucle" / tecla `Z` | botón |
| Ajustar a canción | botón "⤢ todo" / tecla `Shift+Z` | botón |
| Zoom rápido | doble clic (×2 anclado) | doble tap |

- Todo con **Pointer Events** y `setPointerCapture`. El canvas usa `touch-action: pan-y`: deslizar en vertical desplaza la página y en horizontal mueve la onda. `pointercancel` (el navegador se queda el gesto) nunca cuenta como toque.
- **Táctil:** tocar un selector no lo mueve; el arrastre empieza al desplazar el dedo más de 8 px (3 px con ratón) y continúa desde donde está el dedo, sin salto. El desplazamiento automático en los bordes solo se activa después de haber salido de ellos. Las asas A/B se agarran a ±26 px y sus líneas a ±12 px en toda la altura. La franja entre A y B **solo** se agarra por su asa central (±24 px), para no mover el bucle entero por accidente. La tolerancia para distinguir toque de arrastre es de 10 px. Tocar después de B con Repetir activo salta ahí, desactiva el bucle y lo avisa.
- Al arrastrar un marcador cerca del borde del viewport, **auto-scroll** suave.
- Al arrastrar un marcador se muestra una **lupa** flotante con la posición exacta (mm:ss.mmm) y, por debajo de 2 ms/px, un recorte ampliado de la onda alrededor del marcador.

### 6.4 Render

Dos canvas superpuestos con `devicePixelRatio` respetado:

1. **Capa de onda** (estática entre cambios de viewport): se redibuja solo cuando cambian `current` viewport, la canción, el tema o el tamaño. Durante animaciones de zoom se redibuja cada frame (es barato: una pasada por columna de píxel).
   - Para cada columna: elegir el nivel de la pirámide con bin ≤ `samplesPerPx` y agregar `min/max` de los bins que caen en la columna. Construir **un solo `Path2D`** con el contorno superior (max) de izquierda a derecha y el inferior (min) de vuelta; un `fill`.
   - Segunda pasada opcional con `rms` para el relleno interior (color de acento más intenso).
   - **Parte reproducida vs. no reproducida:** se pinta la onda dos veces con `clip` en el cabezal (gris claro a la derecha, acento a la izquierda). La región del bucle se tinta con un rectángulo semitransparente detrás de la onda.
   - Rejilla vertical de la regla, muy tenue, en esta capa.
2. **Capa de superposición** (60 fps mientras suena): cabezal (1 px nítido + halo de 3 px), banderas y líneas A/B, cursor de hover con tiempo, selección en curso. Solo se limpia y repinta el rectángulo necesario.

Detalles de calidad:

- Tiempo → píxel con redondeo a medio píxel para líneas de 1 px nítidas.
- `ResizeObserver` → recalcular tamaño físico del canvas; nunca leer layout dentro del rAF.
- `OffscreenCanvas` **no** es necesario; se mantiene todo en el hilo principal porque el coste por frame es bajo (< 2 ms en un móvil medio para 1 000 columnas).

### 6.5 Seguimiento del cabezal

Modos: **suave** (por defecto), **por páginas**, **ninguno**.

- *Suave:* mientras suena, la vista va **pegada al cabezal** en el 35 % del ancho, sin retraso. Si estaba desplazada (al empezar a seguir o tras un salto del bucle), la diferencia se reduce de forma exponencial (τ = 140 ms) mientras la vista sigue moviéndose con la canción.
- Las columnas de la onda están **ancladas al tiempo absoluto** (cada columna representa siempre las mismas muestras y solo se traslada), y la regla, las marcas y el cabezal se dibujan con posición subpíxel. Así nada titila ni avanza a saltos de píxel.
- Cualquier gesto del usuario sobre la onda **pausa el seguimiento**; se reanuda solo tras 2.5 s sin interacción o al pulsar el botón "seguir". El icono del botón indica el estado.
- Con el bucle activo y zoom ≥ bucle, el seguimiento no mueve nada: el bucle cabe entero y el cabezal se mueve él.

### 6.6 Regla de tiempo adaptativa

- Pasos candidatos (s): `1e-3, 2e-3, 5e-3, 1e-2, 2e-2, 5e-2, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600`.
- Se elige el **menor paso cuyo espaciado ≥ 90 px** como marca mayor; menor = mayor/5 (o /4 para 15/30/60).
- Formato de etiqueta según paso: `m:ss` (≥ 1 s), `m:ss.d` (≥ 0.1 s), `m:ss.dd` (≥ 0.01 s), `m:ss.ddd` (< 0.01 s). Fuente monoespaciada o `font-variant-numeric: tabular-nums`.
- **Cambio de escala suave:** cuando el paso cambia, las etiquetas del paso anterior se desvanecen y las nuevas aparecen (opacidad animada 150 ms), y las marcas menores "crecen" a mayores. Nada parpadea.
- Las etiquetas se **dibujan en la capa de onda** (cambian con el viewport, no con el cabezal) y se evita solapamiento comprobando el ancho medido con `measureText` (cacheado por formato).
- Al pasar el ratón por la regla: tooltip con el tiempo exacto; clic = seek; arrastre = desplazar.

### 6.7 Minimapa (overview)

- Tira de 40–48 px de alto sobre la onda principal: onda completa (2 000 bins), región del bucle, cabezal y **ventana del viewport** como rectángulo con bordes arrastrables.
- Arrastrar la ventana = pan; arrastrar sus bordes = zoom; tap fuera = centrar ahí.
- Todo pasa por el mismo `target` viewport → animación coherente.

### 6.8 Selectores A y B (cómo se crea el bucle)

**El bucle se crea siempre con los dos selectores.** No hay gestos ocultos (nada de pulsación larga ni Shift+arrastre):

- Al abrir una canción sin bucle, A y B aparecen ya en la onda (A al 25 % y B al 50 % de lo visible). El usuario los arrastra a donde quiera. Botones "A aquí" / "B aquí" los colocan en el cabezal.
- **Ajuste fino = zoom.** Arrastrar un selector mueve el tiempo según el zoom actual: con la canción entera a la vista se mueve a saltos de segundos; al hacer zoom, el mismo gesto de dedo mueve milisegundos. Mientras se arrastra se puede pellizcar/hacer rueda para acercarse sin soltar el selector, que sigue pegado al dedo.
- Si un selector queda fuera de la vista al hacer zoom, aparece una pestaña en el borde ("◀ A") que lo trae de vuelta al tocarla (zoom animado hasta él).
- La franja entre A y B se puede arrastrar para desplazar el bucle entero sin cambiar su duración.

- Bandera arriba con la letra, línea vertical de 1 px, color propio (A: acento; B: acento secundario). Región entre ambos tintada.
- Restricciones: `A ≥ 0`, `B ≤ duración`, `B − A ≥ 50 ms`. Si al arrastrar A se acerca a B, A se detiene (no se intercambian).
- Al soltar: ajuste a cruce por cero (si activo), guardado en el estado de canción, reprogramación en el motor.
- Ajuste fino en el panel: botones ±1 ms, ±10 ms, ±100 ms (pulsación mantenida = repetición acelerada), campo editable `mm:ss.mmm`, botones "A aquí"/"B aquí" (en el cabezal).

---

## 7. Interfaz: pantallas, secciones y sistema de diseño

### 7.1 Lenguaje visual: un Walkman de los 80

La app es un aparato, no un panel de control. Todo sale de un casete portátil de los 80, en blancos, grises y negros.

- **Carcasa** de plástico gris muy claro (`--shell #e5e5e2` sobre `--page #f2f2f0`). En tema oscuro, la "edición negra" (`#222224` sobre `#171718`). Contiene la ventana de la cinta, el contador y las teclas. Tiene radio grande (28 px), un brillo de 1 px arriba y una rejilla de agarre estriada.
- **Ventana de la cinta**: el panel grafito (`--window #232324`) con bisel interior donde corre la onda y el minimapa. Es igual en los dos temas. Dentro, la onda es gris y la parte reproducida, blanca.
- **Un solo color: rojo piloto** (`--led #e5443a`). Solo para el **cabezal** (línea fina en la onda y el minimapa) y el **piloto** de la tecla Play. Rojo = "aquí está la cinta ahora".
- **A y B sin color**: A es una asa blanca rellena con línea continua y B, una asa con contorno y línea discontinua. Se distinguen por la forma, no por el color.
- **Teclas mecánicas** (`.key`): degradado, canto inferior de 3 px y hundimiento de 2 px al pulsar. Play y Repetir A–B **se quedan hundidas** mientras están activas, como los pulsadores del aparato. Las velocidades y afinaciones son filas de teclas pegadas donde la elegida queda hundida.
- **Contador de cinta** con dígitos en celdas grafito y **dos bobinas** a los lados. La bobina izquierda pierde cinta y la derecha la gana según la posición. Giran a velocidad lineal constante, así que la que tiene menos cinta gira más rápido, y su ritmo depende de la velocidad elegida. Con `prefers-reduced-motion` no giran.
- **Fader** con ranura hundida y mando estriado para la velocidad.
- **Placas** para los mandos secundarios (Bucle, Velocidad, Afinación): sin fondo ni sombra, solo línea fina y radio de 18 px. Se diferencian de la carcasa a propósito.
- **Tipografía**: Archivo variable (autoalojada, funciona sin conexión), usando su eje de anchura. El logotipo "WaveLoop" va en 800, cursiva y anchura 125, como una serigrafía de los 80. Los rótulos de sección van en anchura 118, en minúscula (nada de versalitas). El texto va en anchura 100. Las cifras van siempre en `tabular-nums`.
- **Iconos**: Lucide (`lucide-vue-next`), con trazo fino y en el color del texto.
- **Movimiento**: solo el que responde a una acción (teclas que se hunden, zoom suave) más las bobinas, que comunican que suena. Duraciones de 90 y 180 ms.
- **Objetivos táctiles** de al menos 40–48 px. Foco visible con anillo del color del texto.

Tokens en `src/styles/tokens.css`.

### 7.2 Pantallas

**1. Biblioteca** (`/`)

- Cabecera: título "WaveLoop", botón **Importar** (abre selector; también acepta arrastrar y soltar en toda la pantalla y "Abrir con…" del sistema vía `file_handlers`).
- Buscador (filtra por título).
- Lista: cada fila = título (nombre del archivo limpiado), duración, número de bucles guardados, última vez abierta. Deslizar/menú → renombrar, eliminar.
- Estado vacío con una sola frase y el botón de importar en grande.
- Importación: barra de progreso por archivo (decodificando → calculando picos → listo). Se pueden importar varios a la vez; se procesan en serie.

**2. Reproductor** (`/song/:id`) — la pantalla principal, dividida en cuatro secciones apiladas en móvil:

```
┌──────────────────────────────────────────────┐
│ ‹  Título de la canción                   ⋯  │  A. Cabecera
├──────────────────────────────────────────────┤
│ ▁▂▃▅▂▁▃▆▇▅▂▁ [▭ ventana ]▁▂▃▂▁              │  B. Minimapa
│ 0:30      0:35      0:40      0:45     0:50  │     Regla
│      A|▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓|B                 │     Onda principal
│  ░▒▓▓▒░░▒▓█▓▒░ ▌ ░▒▓▓▒░░▒▓▓▒░░▒▓▓▒░         │     (zoom, cabezal)
│                          [−][+][⤢bucle][⤢todo][seguir]  │
├──────────────────────────────────────────────┤
│              0:37.482                        │  C. Transporte
│         A 0:30.120  ·  B 0:45.000            │
│    ⏮A    −5s    (  ▶  )    +5s    🔁        │
├──────────────────────────────────────────────┤
│ BUCLE                                        │  D. Paneles
│  A [0:30.120] −100 −10 −1 | +1 +10 +100  A aquí│
│  B [0:45.000] −100 −10 −1 | +1 +10 +100  B aquí│
│  Duración 14.880 s · ajustar a cruce por cero ☑│
│  Guardados: ● Solo  ● Puente  ● Intro   + Guardar│
│  ⇩ Exportar bucles   ⇧ Importar bucles       │
│                                              │
│ VELOCIDAD  (el tono no cambia)               │
│                 80 %                         │
│  [100][90][80][70][60][50]                   │
│  −5  −1  ─────────●────────  +1  +5           │
│                                              │
│ AFINACIÓN  (opcional, no cambia el tempo)    │
│  La origen [440.0] Hz → destino [432.0] Hz   │
│  [432][440][442][444]   −31.8 cents  Original│
│                                              │
│ CANCIÓN  (plegado)                           │
│  Volumen · Seguimiento · Modo ligero · Info  │
└──────────────────────────────────────────────┘
```

- En **escritorio / apaisado** (≥ 900 px): B ocupa todo el ancho arriba (onda más alta), debajo dos columnas: izquierda C + "Bucle", derecha "Velocidad" + "Afinación" + "Canción".
- El **tiempo actual** grande es el elemento visual dominante tras la onda; A y B pequeños debajo. Tocar el tiempo actual permite teclear una posición.
- Botón play circular, 64 px, único elemento relleno con acento en toda la pantalla.
- El botón de bucle 🔁 muestra estado con relleno suave; cuando el bucle salta, la región tintada hace un pulso muy sutil de opacidad (120 ms). Es el único "adorno", y es informativo.
- Lista de bucles guardados: chips con punto de color; tap = cargar (anima marcadores y zoom hacia el bucle); menú ⋯ = renombrar, cambiar color, eliminar, reordenar. Debajo, **Exportar bucles** (descarga `Título.waveloop.json`) e **Importar bucles** (ver §8.1).

**3. Ajustes** (`/settings`)

- Apariencia: tema (auto/claro/oscuro), reducir movimiento (sigue al sistema o forzar).
- Motor: calidad (normal/ligero), rango de velocidad extendido, tamaño máximo de archivo.
- Almacenamiento: espacio usado / cuota (`navigator.storage.estimate()`), botón "mantener datos" (`persist()`), exportar los bucles de todas las canciones de una vez.
- Atajos de teclado (lista).
- Acerca de / versión / "hay una actualización".

### 7.3 Atajos de teclado (escritorio)

`Espacio` play/pausa · `I` / `O` A/B en el cabezal · `L` bucle on/off · `Enter` ir a A · `←/→` −/+5 s (`Shift` = 1 s, `Alt` = 10 ms nudge del último marcador tocado) · `+/−` zoom · `Z` zoom al bucle · `Shift+Z` todo · `[ ]` velocidad −/+1 % (`Shift` = 5 %) · `0` velocidad al 100 %. Se ignoran con el foco en campos de texto.

### 7.4 Micro-estados que no se pueden olvidar

- Cargando canción: minimapa desde caché + esqueleto en la onda + barra fina de progreso bajo la cabecera.
- Contexto suspendido (p. ej. iOS tras una llamada): banda discreta "Toca para reanudar el audio".
- Archivo no decodificable: toast con formato detectado y sugerencia (convertir a mp3/m4a).
- Sin espacio: aviso al importar con lo que ocupa.
- Actualización disponible: toast persistente "Nueva versión · Recargar".

### 7.5 Accesibilidad

- Todos los controles con `aria-label`; deslizadores nativos estilizados (`<input type=range>`) para heredar teclado y lector de pantalla.
- Anillo de foco visible (`:focus-visible`).
- Contraste AA en ambos temas (comprobado con los tokens).
- La onda tiene descripción textual (`aria-describedby`: posición, A, B) y los marcadores se pueden mover por teclado.

---

### 7.6 Idiomas, ajustes, atajos y aviso legal (implementado)

- **Idiomas: español e inglés, obligatorios.** Todos los textos viven en `src/i18n/es.ts` (referencia) y `src/i18n/en.ts`, tipado contra el español: si falta una clave en inglés, no compila. La primera vez se elige según el idioma del navegador (español si alguno de sus idiomas es `es*`, si no, inglés). El selector **ES / EN** está en la cabecera de la biblioteca, en el pie de todas las páginas y en Ajustes; la elección se guarda. `<html lang>` y el título de la pestaña siguen al idioma.
- **Pie de página** en todas las pantallas: Ajustes, Atajos de teclado, Aviso legal y privacidad, «Tus canciones no salen de este dispositivo» y «Hecho por nachodiaz.es» (enlace).
- **Ajustes** (`/ajustes`): idioma; tema (automático, claro u oscuro); menos movimiento; bucles precalculados; salto de atrás/adelante (2, 5 o 10 s); seguir el cabezal y evitar clics por defecto; almacenamiento (uso, protección frente a borrados con `storage.persist()`, copia de todos los bucles y borrar todo); versión y búsqueda de actualizaciones. Se guardan en `localStorage` del navegador.
- **Atajos** (`/atajos`, también con la tecla `?`): tablas con las teclas dibujadas como las del aparato, más gestos de ratón y táctiles. Los símbolos se leen por carácter (`e.key`), así que funcionan igual en teclado español y estadounidense; la velocidad también va con ↑/↓.
- **Aviso legal y privacidad** (`/legal`): las canciones no salen del dispositivo, qué se guarda y cómo borrarlo, sin cuentas, analítica ni cookies de seguimiento, alojamiento en Cloudflare Pages, archivos exportados, derechos de autor y condiciones. Los datos del titular están en `src/legal.ts`: solo se muestran los que estén rellenos (nombre, NIF, domicilio, correo).

## 8. Datos y persistencia

Base `waveloop`, versión 1, con `idb`:

| Store | Clave | Contenido |
|---|---|---|
| `songs` | `id` (uuid) | `title, fileName, mimeType, size, duration, sampleRate, channels, addedAt, lastOpenedAt, overviewPeaks: Int8Array(4000)` (2 000 bins × min/max) |
| `files` | `songId` | `blob: Blob` (el archivo original). Separado para que listar la biblioteca no cargue blobs. |
| `loops` | `id` (uuid), índice `songId` | `songId, name, a, b, color, order, createdAt` |
| `songState` | `songId` | `rate, tuningFromHz, tuningToHz, volume, lastPosition, activeLoopId, loopEnabled, draftLoop: {a,b}, viewport: {start, pxPerSec}, followMode` |
| `settings` | `key` | valores globales (tema, calidad, etc.) |

- Escrituras en `songState` con *debounce* de 500 ms (y al salir de la pantalla / `visibilitychange: hidden`).
- Se pide `navigator.storage.persist()` tras la primera importación, explicando en una línea por qué.
- Eliminar canción = transacción que borra `songs`, `files`, `loops`, `songState`.
- Migraciones por versión de esquema en `src/data/db.ts` (`upgrade(db, oldVersion)`).

### 8.1 Exportar e importar bucles

Formato `Título.waveloop.json`:

```json
{
  "format": "waveloop-loops",
  "version": 1,
  "song": { "title": "Hotel California", "duration": 390.48, "fileName": "hotel.mp3" },
  "loops": [
    { "name": "Solo", "a": 261.120, "b": 289.004, "color": 2, "order": 0 }
  ],
  "rate": 0.85,
  "tuning": { "fromHz": 440, "toHz": 432 }
}
```

- **Exportar:** desde el panel de bucles de la canción. En móvil usa `navigator.share` con el archivo si está disponible (para mandarlo por WhatsApp/Drive); si no, descarga normal.
- **Importar:** se elige el `.json` (o se arrastra sobre el reproductor). Se valida `format` y `version`; si la duración de la canción abierta difiere más de 0.5 s de la del archivo, aviso: "Estos bucles son de otra versión de la canción" (se puede importar igual).
- Los bucles importados se **añaden** a los existentes; si coincide el nombre, se añade " (2)". Los que caigan fuera de la duración se recortan o se descartan con aviso.
- Exportación global desde Ajustes: un único JSON con un bloque por canción (sin audio).

---

## 9. PWA y despliegue

- `vite-plugin-pwa` con `registerType: 'prompt'` → el toast de actualización lo controla la app, no se recarga sola a mitad de una práctica.
- Precache: app shell, JS/CSS con hash, `.wasm` y el módulo del worklet. Sin rutas de red en runtime (todo es local).
- `manifest.webmanifest`: `name` "WaveLoop", `short_name` "WaveLoop", `display: standalone`, `orientation: any`, `theme_color`/`background_color` por tema, iconos 192/512 + `maskable`, `file_handlers` para `audio/*` (abrir con), `launch_handler: { client_mode: 'focus-existing' }`.
- Cloudflare Pages: `_headers` con `Cache-Control: public, max-age=31536000, immutable` para `/assets/*` y `no-cache` para `index.html`, `sw.js` y el manifest. Comprobar que `.wasm` se sirve como `application/wasm` (Pages lo hace).
- **No** hacen falta COOP/COEP (no usamos `SharedArrayBuffer`).
- Vite: el módulo del worklet de Signalsmith se carga con `new URL('signalsmith-stretch/…', import.meta.url)` o copiando el `.mjs`/`.wasm` a `public/` si el bundler lo complica; se decide en la Fase 1 (es una de las primeras cosas a verificar).
- Entornos: `main` → producción; previews por rama automáticos de Pages para probar en el móvil con URL.

**Notas iOS (PWA instalada)**

- El audio se para al bloquear la pantalla o cambiar de app. Para practicar con la app abierta no importa; se documenta en Ajustes › Acerca de. Si molesta, la salida es Capacitor (§15).
- `AudioContext` solo arranca tras gesto; se reutiliza el primer gesto de la sesión.
- Memoria más ajustada: límite de archivo y "modo ligero" activado por defecto en iOS.

---

## 10. Estructura del proyecto y APIs internas

```
waveloop/
├─ public/                     iconos, _headers
├─ src/
│  ├─ main.ts · App.vue · router.ts
│  ├─ styles/        tokens.css · base.css · motion.css
│  ├─ engine/        (SIN Vue)
│  │   ├─ AudioEngine.ts        clase principal (§5.4)
│  │   ├─ stretchNode.ts        creación/config del nodo Signalsmith
│  │   ├─ decode.ts             File → canales Float32 + mono
│  │   ├─ clock.ts              extrapolación de posición
│  │   ├─ zeroCross.ts          ajuste a cruce por cero
│  │   └─ types.ts
│  ├─ workers/
│  │   └─ peaks.worker.ts       pirámide de picos + overview
│  ├─ waveform/     (SIN Vue; recibe un canvas y un estado)
│  │   ├─ Viewport.ts           modelo + suavizado + límites + anclaje
│  │   ├─ PeaksPyramid.ts       estructura + consulta por columna
│  │   ├─ WaveRenderer.ts       capa de onda
│  │   ├─ OverlayRenderer.ts    cabezal, marcadores, hover
│  │   ├─ Ruler.ts              pasos, etiquetas, transiciones
│  │   ├─ Overview.ts           minimapa
│  │   ├─ Gestures.ts           pointer events → acciones de viewport/marcadores
│  │   └─ format.ts             mm:ss.mmm
│  ├─ data/
│  │   ├─ db.ts                 esquema idb + migraciones
│  │   └─ repositories.ts       songs/loops/state
│  ├─ stores/      library.ts · player.ts · ui.ts
│  ├─ components/
│  │   ├─ waveform/  WaveformView.vue · OverviewStrip.vue · MarkerFlag.vue · ZoomControls.vue
│  │   ├─ player/    Transport.vue · TimeDisplay.vue · LoopPanel.vue · SavedLoops.vue
│  │   │             SpeedPitchPanel.vue · SongSettingsPanel.vue
│  │   ├─ library/   SongList.vue · SongRow.vue · ImportButton.vue · ImportProgress.vue
│  │   └─ ui/        Card.vue · Slider.vue · IconButton.vue · Toast.vue · Sheet.vue
│  ├─ views/        LibraryView.vue · PlayerView.vue · SettingsView.vue
│  └─ composables/  useKeyboardShortcuts.ts · useMediaSession.ts · useRaf.ts
├─ tests/           viewport.test.ts · ruler.test.ts · peaks.test.ts · format.test.ts
├─ dev/engine.html  página pelada para probar el motor sin UI (Fase 1)
├─ SPEC.md
└─ vite.config.ts
```

**Firmas clave**

```ts
// waveform/Viewport.ts
class Viewport {
  constructor(opts: { duration: number; width: number; minPxPerSec?: number; maxPxPerSec?: number });
  target: { start: number; pxPerSec: number };
  current: { start: number; pxPerSec: number };
  zoomBy(factor: number, anchorPx: number): void;      // multiplica pxPerSec, mantiene anchorPx fijo
  zoomTo(start: number, end: number, pad?: number): void; // animado (τ lento)
  panBy(px: number): void;
  setWidth(px: number): void;
  tick(dtMs: number): boolean;                          // avanza current → target; true si cambió
  timeToPx(t: number): number; pxToTime(x: number): number;
}

// waveform/PeaksPyramid.ts
interface PeaksLevel { binSize: number; min: Int8Array; max: Int8Array; rms?: Int8Array }
class PeaksPyramid {
  levels: PeaksLevel[]; sampleRate: number; length: number;
  levelFor(samplesPerPx: number): PeaksLevel | null;    // null → pintar desde mono
  columnMinMax(level: PeaksLevel, s0: number, s1: number, out: [number, number]): void;
}

// waveform/Ruler.ts
function chooseStep(pxPerSec: number, minPx = 90): { major: number; minor: number; format: TimeFormat };
function ticks(viewport, step): Array<{ t: number; major: boolean; label?: string }>;

// workers/peaks.worker.ts (mensajes)
type In  = { type: 'build'; mono: Float32Array; sampleRate: number };
type Out = { type: 'done'; mono: Float32Array; levels: PeaksLevel[]; overview: Int8Array };
```

---

## 11. Plan de trabajo por fases

Cada fase termina con algo que se puede probar. No se empieza la siguiente sin cumplir los criterios de aceptación.

### Fase 0 — Esqueleto (½ día)

- Vite + Vue 3 + TS estricto + Pinia + Router + Vitest + ESLint/Prettier.
- Tokens CSS y tema claro/oscuro.
- `vite-plugin-pwa` configurado (aunque aún no haya nada que cachear).
- Deploy inicial a Cloudflare Pages conectado al repo.

**Aceptación:** la URL de Pages sirve la app vacía, instalable, con tema oscuro/claro.

### Fase 1 — Motor de audio (3–4 días)

1. `dev/engine.html`: página sin Vue con botones toscos: cargar archivo, play/pause, seek, A/B, bucle on/off, velocidad.
2. Integrar `signalsmith-stretch` con Vite (resolver la carga del worklet/wasm; documentar la solución en `engine/stretchNode.ts`).
3. `decode.ts`, `AudioEngine.ts`, `clock.ts`, `zeroCross.ts`.
4. Medir: latencia reportada; desviación del salto de bucle (grabar la salida con `MediaStreamDestination` y comprobar en Audacity que el periodo es exacto); CPU en un Android medio con `blockMs` 100 vs `cheaper`.
5. Probar formatos: mp3, m4a, wav, flac, ogg en Chrome, Firefox, Safari; anotar la matriz real.

**Aceptación:** bucle de 2 s repetido 100 veces sin deriva ni clic audible con ajuste a cruce por cero; velocidad 50 % sin cambio de tono perceptible; cambio de velocidad en marcha sin cortes; `position()` coincide con lo que se oye (±15 ms) comprobado con un clic de metrónomo.

### Fase 2 — Forma de onda y zoom (4–5 días)

1. `peaks.worker.ts` + `PeaksPyramid`.
2. `Viewport` con suavizado, límites elásticos y anclaje. Tests unitarios.
3. `WaveRenderer` + `OverlayRenderer` (dos capas, DPR).
4. `Ruler` con pasos adaptativos y transición de etiquetas. Tests.
5. `Gestures`: rueda, pellizco, arrastre, doble tap, marcadores con lupa y auto-scroll.
6. `Overview` (minimapa) enganchado al mismo viewport.
7. Seguimiento del cabezal (tres modos).

**Aceptación:** 60 fps sostenidos pellizcando y arrastrando en un Android medio (medido con el perfilador: < 8 ms por frame); zoom desde canción entera hasta ver muestras sin saltos; regla legible en todos los niveles sin solapes ni parpadeos; colocar un marcador con precisión de 1 ms con el dedo usando la lupa.

### Fase 3 — Pantalla de reproductor y persistencia (4 días)

1. `db.ts` + repositorios + stores.
2. `PlayerView` completa: cabecera, onda, transporte, paneles Bucle / Velocidad / Afinación / Canción.
3. Bucles guardados (crear, cargar con animación, renombrar, color, reordenar, eliminar) y **exportar/importar** por canción.
4. Estado por canción guardado y restaurado (incluido viewport).
5. Atajos de teclado y Media Session.
6. Layout escritorio/apaisado.

**Aceptación:** cerrar y reabrir la app deja todo exactamente como estaba; todos los controles usables con una mano en móvil; ninguna acción tarda > 100 ms en reflejarse en pantalla.

### Fase 4 — Biblioteca, PWA y despliegue (2–3 días)

1. `LibraryView`: importar (selector, arrastrar, `file_handlers`), progreso, lista, buscar, renombrar, eliminar.
2. Overview en caché para carga instantánea del minimapa.
3. Ajustes.
4. Toast de actualización, `persist()`, `estimate()`.
5. Iconos, manifest definitivo, `_headers`, Lighthouse PWA.

**Aceptación:** Lighthouse PWA 100, instalable en Android/escritorio/iOS, funciona en modo avión, importar una canción de 5 min tarda < 4 s en un Android medio hasta poder darle a play.

### Fase 5 — Pulido y pruebas con gente (1 semana, en paralelo con uso real)

- Pasarla a 5–10 músicos con 3 preguntas: ¿qué te ha costado?, ¿qué echas de menos?, ¿la volverías a abrir?
- Arreglar lo que salga; revisar micro-estados (§7.4) y accesibilidad.
- Etiquetar `v1.0.0`.

**Total estimado: 3–4 semanas de trabajo efectivo.**

---

## 12. Pruebas, rendimiento y matriz de dispositivos

**Unitarias (Vitest):** `Viewport` (anclaje, límites, suavizado converge), `Ruler` (elección de paso, formato, no solapes), `PeaksPyramid` (niveles correctos, consulta por columna), `format` (mm:ss.mmm redondeos), `zeroCross`.

**Motor (manual con checklist + grabación):** las mediciones de la Fase 1, repetidas en cada dispositivo de la matriz antes de cada release.

**Presupuestos de rendimiento**

| Métrica | Objetivo |
|---|---|
| Frame durante zoom/pan | < 8 ms (móvil medio), < 4 ms (escritorio) |
| Frame en reproducción (solo overlay) | < 2 ms |
| Importar 5 min mp3 → play | < 4 s móvil, < 1.5 s escritorio |
| Memoria pico con canción de 5 min | < 250 MB |
| Respuesta de cualquier control | < 100 ms visible, cambio de audio ≤ latencia + 10 ms |
| JS inicial (gzip) | < 180 kB sin contar WASM |

**Matriz de dispositivos**

- Android: Chrome (gama media, p. ej. 4 GB RAM) y Firefox.
- iOS: Safari (iPhone de ≥ 4 años) como PWA instalada y en navegador.
- Escritorio: Chrome, Firefox, Safari (macOS), Edge.
- Linux (tu Ubuntu Budgie): Chrome y Firefox, con atajos de teclado.

---

## 13. Riesgos y mitigaciones

| Riesgo | Probabilidad | Mitigación |
|---|---|---|
| Clic audible en el salto de bucle con material denso | media | Cruce por cero por defecto. Plan B: worklet propio que lee el buffer, hace crossfade de 3–5 ms en el salto y alimenta al nodo Signalsmith en modo *live input*. El coste es perder `inputTime` y llevar el reloj nosotros (ya lo hacemos en parte). |
| Carga del worklet/wasm de Signalsmith peleándose con Vite | media | Resolver en el primer día de la Fase 1; copiar `.mjs`/`.wasm` a `public/` si hace falta y cargar por URL absoluta. |
| Memoria en iOS con archivos largos | media | Límite de duración, modo ligero (mono decimado), descarga de la canción anterior siempre. |
| Audio en segundo plano en iOS PWA | segura | Documentado; salida = Capacitor en v1.x. |
| `decodeAudioData` no soporta algún formato (flac/ogg en Safari) | alta | Detectar error y avisar con formato detectado; matriz real documentada tras la Fase 1. |
| Rendimiento del render a zoom medio en móviles flojos | baja | Un `Path2D` por capa; nivel de pirámide bien elegido; redibujo solo cuando cambia el viewport. |
| Deriva entre cabezal visual y audio | baja | Compensación por latencia + corrección suave cada 20 ms; verificación con metrónomo en Fase 1. |

---

## 14. Decisiones tomadas

1. **Una sola onda.** Siempre se pinta una onda, sea la canción mono o estéreo (si es estéreo, la mezcla (L+R)/2). No hay vista por canales.
2. **Bucle con selectores A/B** arrastrables; el ajuste fino viene del zoom (§6.8). Sin gestos ocultos para crear bucles.
3. **Exportar e importar bucles por canción** entra en la v1 (§8.1).
4. **Almacenamiento:** las canciones se guardan dentro del navegador (IndexedDB), no hace falta decidir nada más.
5. **Velocidad sin tocar el tono, siempre.** Se baja progresivamente (100 → 90 → 80…). La única forma de cambiar el tono es la **afinación de referencia** en Hz (440 → 432, 442…), opcional y sin cambiar el tempo. Sin transposición por semitonos en la v1.
6. **Sin colores en los bucles.** Interfaz monocroma; el bucle activo se marca invirtiendo el renglón (fondo negro, texto blanco).

---

## 15. Después de la v1

- **v1.1:** cuenta atrás antes de cada repetición, metrónomo opcional sobre el bucle.
- **v1.2:** pedal Bluetooth (mapeo de teclas configurable; la base ya está con los atajos), marcadores sueltos (no solo A/B), notas de texto por bucle.
- **v2:** Capacitor para App Store / Play Store (audio en segundo plano en iOS, "abrir con" nativo), detección de BPM.
