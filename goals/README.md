# Objetivos de WaveLoop

Hoja de ruta para que la app pase de "funciona" a "fina": fácil sin manual, sonido impecable y lista para crecer. Se trabaja en la rama `develop`; cada objetivo cerrado se fusiona a `main` (que publica Cloudflare Pages).

**Regla de oro:** cada objetivo quita trabajo al músico, no le añade controles. Si una función nueva necesita explicación, todavía no está lista.

Documentos de apoyo:

- [youtube.md](./youtube.md): ¿bucles y listas con vídeos de YouTube? Análisis y propuesta.
- [pruebas-usuarios.md](./pruebas-usuarios.md): guion de las pruebas con músicos (G8).
- [competencia.md](./competencia.md): qué hacen Anytune, Moises, Transcribe!, Amazing Slow Downer y YouTube, y qué nos llevamos.
- [interfaz.md](./interfaz.md): análisis de la interfaz actual y propuesta para simplificarla.

## Cómo se marca el avance

- [ ] pendiente · [~] en curso · [x] hecho (con enlace al commit o PR)
- Cada objetivo tiene **criterio de hecho** medible. Sin medir, no se cierra.

---

## Fase 1 · Que se entienda sin manual (prioridad máxima)

La interfaz actual enseña todo a la vez: más de 50 controles en la pantalla de una canción. El músico viene a hacer tres cosas: **elegir un trozo, bajarlo de velocidad y repetirlo**. Todo lo demás debe aparecer solo cuando hace falta. Detalle en [interfaz.md](./interfaz.md).

- [x] **G1. Pantalla de canción en tres zonas** (`363b27b`): onda + transporte, velocidad, bucles. Afinación y Entrenar pasan a un panel «Más» (hoja inferior en móvil).
  *Hecho cuando:* a primera vista hay ≤ 15 controles y una persona nueva completa "repetir el solo al 70 %" sin ayuda.
  *Estado:* de más de 50 controles a 25 (18 contando los escalones de velocidad como uno). Falta validar con G8 y, si hace falta, ocultar −/+ de zoom en táctil (el pellizco ya lo hace).
- [x] **G2. Ajuste fino bajo demanda** (`b379a65`): los campos de tiempo y los botones ±1/±10/±100 ms desaparecen de la vista normal y salen al tocar la etiqueta A o B (popover con lupa de la onda).
- [x] **G3. Crear un bucle con un gesto** (`195e2bd`, revisado después): arrastrar por la regla de tiempo, mantener pulsado y arrastrar sobre la onda, o Mayús + arrastrar, crea A–B directamente; arrastrar la onda desplaza la canción; «Nuevo bucle» solo pone nombre. Al soltar, el bucle suena.
- [x] **G4. Primer uso guiado sin texto largo** (`da99e8b`): canción de ejemplo propia (CC0) con botón en la biblioteca vacía; no se carga sola: canción de ejemplo libre de derechos (unos 20 s) ya cargada la primera vez; A y B laten una vez; una sola pista contextual ("Arrastra A y B") que desaparece al primer arrastre.
- [x] **G5. Velocidad con un solo gesto principal** (`9422efe`): escalones 100…50 grandes; − y + visibles a los lados del número (más claro que una pulsación larga); fuera ±5 y el deslizador.
- [x] **G6. Entrenar como modo, no como formulario** (`9422efe`): botón «Subir sola» en el panel de velocidad; arranca desde tu velocidad actual (o desde el plan si estás al 100 %), +5 cada 2 vueltas por defecto; el plan se edita en «Más».
- [x] **G7. Exportar/Importar y «Evitar clics» fuera de la vista** (`363b27b`): al menú ⋯ de la lista de bucles y a Ajustes.
- [ ] **G8. Pruebas de uso con 5–10 músicos** — guion listo en [pruebas-usuarios.md](./pruebas-usuarios.md); necesita personas reales (guitarra, bajo, batería, voz, viento): 5 tareas cronometradas, grabación de pantalla con permiso. Repetir tras G1–G7.
  *Hecho cuando:* todas las tareas < 30 s de media y ninguna pregunta "¿esto qué hace?".

## Fase 2 · Práctica de verdad (lo que la competencia ya da por hecho)

- [ ] **G9. Cuenta atrás antes de cada vuelta** (1–2 compases de clic o silencio configurable). Anytune y Moises la tienen; para tocar encima es casi obligatoria.
- [ ] **G10. Marcas de sección** en la onda (Intro, Estrofa, Solo…) además de bucles: tocar una marca salta ahí; dos marcas forman un bucle.
- [ ] **G11. Detección de BPM y rejilla de compases** (en local): bucles que se ajustan a compás; velocidad mostrada también en BPM.
- [ ] **G12. Tap tempo / clic de metrónomo** opcional sobre la canción.
- [ ] **G13. Pedal Bluetooth y MIDI** (Web MIDI): mapeo de 3 acciones (play, volver a A, siguiente bucle). Ya funciona si el pedal envía flechas o Espacio; falta mapeo propio.
- [ ] **G14. Media Session completa**: anterior/siguiente = bucle anterior/siguiente; carátula generada con la onda.
- [ ] **G15. Listas / setlists** y carpetas en la biblioteca.

## Fase 3 · Sonido y rendimiento (medido)

- [ ] **G16. Banco de pruebas de audio automatizado** (ya existen los scripts de medida): tono puro, clics, voz y una mezcla real; pureza, saltos y alineación por voz. Se ejecuta en CI y falla si algo empeora > 1 dB o > 2 ms.
- [ ] **G17. Calidad a velocidades muy bajas (25–40 %)**: comparar los presets de Signalsmith y el tamaño de bloque, y otras librerías (Rubber Band WASM — licencia GPL o comercial, revisar; SoundTouch como plan C). Escuchas a ciegas A/B entre versiones.
- [ ] **G18. Precálculo también fuera del bucle**: renderizar en segundo plano la canción entera a la velocidad elegida (por trozos), para que incluso sin bucle no haya estirador en tiempo real.
- [ ] **G19. Memoria en móvil**: no duplicar audio (hoy: AudioBuffer + copia en el worklet + mezcla mono). Objetivo: canción de 5 min < 150 MB en total. Mono calculado bajo demanda desde el AudioBuffer.
- [ ] **G20. Arranque**: precarga de la onda desde la miniatura guardada, decodificación en Worker (WebCodecs `AudioDecoder` donde exista), objetivo < 1,5 s hasta poder tocar play en un Android medio.
- [ ] **G21. Presupuesto de rendimiento en CI**: tamaño de JS, tiempo de frame con zoom (perfil Playwright) y Lighthouse PWA.

## Fase 4 · Separar instrumentos en el dispositivo (la gran diferencia)

Moises cobra por separar voces/instrumentos en sus servidores. Hoy ya se puede hacer **en el navegador, sin subir nada**, con HT-Demucs exportado a ONNX y onnxruntime-web sobre WebGPU. Encaja con nuestra promesa de privacidad. Detalle en [competencia.md](./competencia.md).

- [ ] **G22. Prueba de concepto**: separar 4 pistas (voz, batería, bajo, resto) de 1 min en un portátil y en un móvil gama media; medir tiempo, memoria y calidad.
- [ ] **G23. Si G22 cumple**: botón «Quitar mi instrumento» con 4 interruptores de pista, procesado en segundo plano con barra de progreso, descarga del modelo solo bajo demanda (aviso del tamaño).
- [ ] **G24. Encabezados COOP/COEP** en Cloudflare (`_headers`) si el motor lo necesita (SharedArrayBuffer); comprobar que nada se rompe.

## Fase 4b · YouTube (pendiente de tu decisión)

- [ ] **G30. Modo YouTube**: vídeos de YouTube como segundo tipo de canción, con bucles aproximados, velocidad limitada a la de YouTube, Subir sola y listas. Ver [youtube.md](./youtube.md).

## Fase 5 · Escalar sin perder la esencia

- [ ] **G25. Tests**: unitarios del modelo de tiempo y de `loopRender`; e2e Playwright de los flujos clave (ya hay scripts sueltos en desarrollo: convertirlos en suite en CI con GitHub Actions).
- [ ] **G26. Capacitor** para App Store / Play Store cuando haya usuarios que lo pidan: audio en segundo plano en iOS y «Abrir con».
- [ ] **G27. Sincronizar bucles entre dispositivos** sin cuentas: archivo de bucles en la nube del usuario (Drive, iCloud) o enlace/QR de bucles (sin audio).
- [ ] **G28. Accesibilidad AA** revisada con lector de pantalla (VoiceOver/TalkBack) y teclado.
- [ ] **G29. Más idiomas** (pt, fr, de, it): la infraestructura de `src/i18n` ya está lista.

## Cómo decidir con datos sin romper la privacidad (pruebas A/B)

WaveLoop promete que no hay analítica. Para medir sin traicionar eso:

1. **Pruebas de uso presenciales o en vídeo** (G8): la fuente principal de decisiones de interfaz.
2. **Variantes A/B locales con participación voluntaria**: un interruptor "Ayudar a mejorar WaveLoop" (apagado por defecto) que envía solo contadores agregados y anónimos (p. ej. "tareas completadas", "tiempo hasta el primer bucle") a un endpoint propio sin cookies ni IP guardada. Requiere actualizar el aviso legal antes de activarlo.
3. **Escuchas a ciegas** para el audio (G17): dos versiones, misma frase, votación A/B.
