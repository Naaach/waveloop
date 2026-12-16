# ¿Bucles y listas con vídeos de YouTube?

**Resumen:** sí se puede, de forma legal, con el reproductor oficial de YouTube (IFrame Player API): pegar un enlace, marcar A–B, repetir, bajar velocidad y guardar listas de vídeos con sus bucles. Pero **no** con la calidad ni las funciones que WaveLoop da con archivos propios, porque YouTube no deja tocar el audio. Propuesta: un «modo YouTube» sencillo y honesto, como segundo tipo de canción.

## Qué permite la API oficial

| Función | ¿Se puede? | Cómo / límite |
|---|---|---|
| Reproducir dentro de WaveLoop | Sí | Reproductor incrustado (iframe) visible, mínimo 200×200 px |
| Bucle A–B | Sí, aproximado | `seekTo(A)` al llegar a B, vigilando `getCurrentTime()` (precisión ~50–150 ms; puede haber un pequeño corte o recarga al saltar) |
| Bajar velocidad sin cambiar tono | Sí, limitado | `setPlaybackRate`; solo las velocidades que YouTube ofrezca para ese vídeo (`getAvailablePlaybackRates`) y es una petición, no una garantía |
| Subir sola (entrenar) | Sí | Con los escalones que permita YouTube |
| Guardar bucles y listas | Sí | En el dispositivo: id del vídeo, título, A/B, velocidad (sin guardar nada de YouTube) |
| Ver la onda del audio | **No** | El audio está en otro origen; no hay acceso a las muestras |
| Afinación en Hz, bucle precalculado sin cortes, cruce por cero | **No** | Necesitan el audio |
| Funcionar sin conexión | **No** | El vídeo viene de YouTube |
| Descargar el audio del vídeo para tratarlo como archivo | **No** | Lo prohíben las condiciones de YouTube; queda fuera |

## Normas de YouTube que hay que respetar

- No modificar ni bloquear las funciones normales del reproductor, ni taparlo; el título y la miniatura se muestran tal cual.
- El servicio tiene que aportar valor propio, no copiar YouTube (bucles con nombre, entrenar y listas de práctica lo cumplen).
- Identificarse con la cabecera Referer (nada de `noreferrer` al incrustar).
- Privacidad: usar el modo de privacidad mejorada (`youtube-nocookie.com`) y **actualizar el aviso legal**: al reproducir un vídeo, YouTube (Google) recibe datos de la conexión. Mostrarlo la primera vez que se pega un enlace.

## Lo que ya existe (y el hueco)

Hay webs y extensiones que hacen bucles y velocidad sobre YouTube (LoopTube, extensiones para Chrome/Firefox, apps como FiveLoop o Snippz). La mayoría son solo eso: un bucle sobre el vídeo. El hueco para WaveLoop es **una sola biblioteca de práctica** donde conviven tus archivos (con onda y calidad máxima) y tus vídeos de YouTube (con bucles y Subir sola), organizada en **listas** (p. ej. «Repertorio del concierto»), con la misma interfaz sencilla.

## Propuesta: «modo YouTube» (después de la fase 1 y G15 listas)

1. **Añadir canción → Pegar enlace de YouTube.** Se guarda `{tipo: 'youtube', videoId, título}`; el título se lee con oEmbed al pegarlo.
2. **Pantalla de canción** igual que ahora, pero:
   - arriba, el reproductor de YouTube en lugar de la ventana de cinta;
   - debajo, una **barra de tiempo** con regla, minimapa y selectores A/B (la misma interacción: arrastrar para marcar, tocar A/B para afinar), sin onda;
   - velocidad: solo los escalones que YouTube permita (se desactivan los demás);
   - sin Afinación; Subir sola con los escalones disponibles.
3. **Bucle:** vigilancia cada ~40 ms; al pasar de B, `seekTo(A, true)`. Avisar en la interfaz de que el salto no es exacto («Bucle de YouTube: aproximado»).
4. **Listas (G15)** para ambos tipos: una lista puede mezclar archivos y vídeos, cada uno con sus bucles.
5. **Exportar bucles**: el mismo `.waveloop.json`, añadiendo `videoId` (permite compartir una lista de práctica de YouTube por enlace o archivo).

**Esfuerzo estimado:** 1–2 semanas. **Riesgos:** cambios en la API o en las normas de YouTube, vídeos con incrustación desactivada (detectar el error y avisar), iOS (reproducción incrustada y velocidad con limitaciones en algunos casos).

## Decisión que necesito de ti

¿Lo queremos como función dentro de WaveLoop (biblioteca única) o como algo aparte? Mi recomendación: dentro, como segundo tipo de canción, porque las listas de práctica mixtas son lo que no ofrece nadie con esta sencillez, y la promesa de privacidad se mantiene para los archivos (los vídeos se marcarían claramente como «de YouTube»).
