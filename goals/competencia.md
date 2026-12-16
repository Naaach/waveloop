# Competencia: qué hacen y qué nos llevamos

Revisado en diciembre de 2026 con sus fichas en las tiendas y webs oficiales.

| App | Modelo | Fuerte en | Flojo en (según reseñas) |
|---|---|---|---|
| **Anytune** (iOS/Mac) | Gratis + packs de pago (Pro, Studio, Import, MIDI/pedal…) | Velocidad sin cambiar tono hasta 0,05×, marcas con nombre, bucles, **Step-it-Up** (sube la velocidad cada vuelta), cuenta atrás con tap-in, letras/tabs con scroll, aislamiento de instrumentos (ReFrame), Apple Watch | Funciones básicas tras muro de pago troceado; quejas de distorsión al cambiar velocidad; solo Apple |
| **Moises** (web, móvil, escritorio) | Suscripción | Separación de pistas con IA (voz, batería, bajo, guitarras…), detección de acordes, tonalidad y BPM, metrónomo y cuenta atrás, setlists | Procesa en la nube (sube tus canciones); cambios de plan que molestan a usuarios; app pesada |
| **Transcribe!** (escritorio) | Licencia | Potencia para transcribir: EQ para aislar, marcas, análisis de notas | Interfaz antigua y densa |
| **Amazing Slow Downer** | Pago único | Hace una cosa y bien: velocidad y tono | Pocas ayudas de práctica |
| **YouTube** | Gratis | Hasta 0,25× sin coste, bucle básico | Sin A/B precisos, sin entrenamiento, calidad mediocre en lento |

## Lo que ya es "lo normal" en la categoría

1. Cambiar velocidad sin tono y tono sin velocidad. ✅ WaveLoop lo tiene (afinación en Hz).
2. Bucle A–B y **marcas con nombre**. ✅ bucles con nombre / ❌ marcas sueltas → G10.
3. **Subida automática de velocidad** por vueltas. ✅ (Entrenar) → simplificar en G6.
4. **Cuenta atrás** antes de tocar. ❌ → G9.
5. BPM / metrónomo. ❌ → G11, G12.
6. **Separar o silenciar instrumentos.** ❌ → G22–G24 (en el dispositivo).
7. Pedal Bluetooth / MIDI. A medias (teclas) → G13.
8. Listas y carpetas. ❌ → G15.

## Dónde puede ganar WaveLoop

- **Privacidad real**: todo en local, sin cuentas. Moises sube el audio a sus servidores; nosotros podemos separar pistas en el propio navegador (HT-Demucs en ONNX + onnxruntime-web con WebGPU ya funciona en proyectos abiertos, procesando más rápido que tiempo real en GPUs de escritorio). Mensaje: "Tus canciones nunca salen de tu móvil, ni para separar instrumentos".
- **Precio honesto**: sin muro troceado como Anytune. Si algún día se cobra, un pago único por lo pesado (separación), y lo básico siempre gratis.
- **Multiplataforma desde el navegador**: Anytune es solo Apple; WaveLoop funciona igual en Android, Linux, Windows y Mac.
- **Sencillez**: las reseñas de todas piden "menos menús". Ganar por ser la que se entiende en 10 segundos (Fase 1).
- **Calidad en bucle**: el empalme precalculado ya es exacto a la muestra y sin cortes; ninguna lo comunica. Medirlo y contarlo (G16).

## Ideas concretas que merece la pena copiar (bien hechas)

- **Tap-in para la cuenta atrás** (Anytune): tocar el pulso para fijar el tempo del clic previo.
- **Velocidad en BPM además de %** (Moises): el músico piensa en BPM.
- **Acordes sincronizados** (Moises): muy valorado por guitarristas; en local con modelos ligeros es posible, pero va después de separar pistas.
- **Fundido al pausar/reanudar** (Anytune): evita el golpe al parar. Fácil con las voces actuales.
- **Control desde el reloj o el pedal**: tocar sin tocar el móvil.
