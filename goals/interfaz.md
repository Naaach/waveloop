# Interfaz: análisis y propuesta para simplificar

## Diagnóstico

La pantalla de una canción enseña ahora **más de 50 controles** a la vez:

| Zona | Controles visibles |
|---|---|
| Onda y herramientas | minimapa, onda, −, +, Encuadrar A–B, Toda, Seguir |
| Transporte | contador editable, ir a A, atrás, play, adelante, repetir |
| Velocidad | número editable, 6 escalones, −5, −1, deslizador, +1, +5 |
| Bucles | Nuevo bucle, lista, 2 campos de tiempo, 12 botones de ms, 2 «Aquí», casilla de clics, Exportar, Importar |
| Entrenar | 4 campos numéricos, escalera, Empezar |
| Afinación | 2 campos en Hz, 4 escalones, 4 botones de ajuste, Volver al original |

Todo funciona y está bien medido, pero **obliga a leer**. El músico llega con la guitarra colgada y una mano ocupada: quiere *marcar el trozo, bajarlo y repetirlo*. Lo demás es para casos concretos.

Principios para la siguiente versión:

1. **Una pantalla, tres decisiones**: qué trozo (onda), a qué velocidad (escalones), cuál de mis bucles (lista).
2. **Lo preciso aparece donde se toca**: el ajuste fino de A sale al tocar A, no en un panel aparte.
3. **Los modos se activan, no se configuran**: Entrenar es un botón con un buen valor por defecto; configurar es opcional.
4. **Nada de texto de ayuda permanente**: si un control necesita una frase al lado, el control está mal.
5. **Una mano**: lo importante, alcanzable con el pulgar en la mitad inferior del móvil.

## Propuesta (móvil primero)

```
┌──────────────────────────────┐
│ ‹ Canciones      Solo      ⋯ │   ⋯ = Afinación, Entrenar (ajustes), Exportar/Importar
├──────────────────────────────┤
│ ▁▂▃▅▂▁▃▆▇▅▂▁ minimapa        │
│ [A]▓▓▓▓▓▓▓▓▓▓[B]   onda      │   tocar A/B → popover: tiempo, ±10 ms, lupa
│                              │   arrastrar sobre la onda → nuevo A–B
├──────────────────────────────┤
│  ◐  0:37.48  ◑               │   bobinas + contador
│ [|◀A]  [◀◀]  [ ▶ ]  [▶▶] [⟲] │
├──────────────────────────────┤
│ 100  90  80  [70]  60  50    │   velocidad: un toque; pulsación larga = ±1 %
│ [ Subir sola ▸ ]             │   Entrenar con valores por defecto
├──────────────────────────────┤
│ ● Solo        0:37 – 0:45    │   bucles: tocar = cargar; deslizar = borrar
│ ○ Puente      1:02 – 1:10    │
│ [+ Guardar este trozo]       │
└──────────────────────────────┘
```

Controles visibles: ~15 (frente a más de 50). Nada se elimina: se mueve a donde se usa.

## Cambios concretos (orden sugerido)

1. Panel «Más» (⋯) para Afinación, configuración de Entrenar, Exportar/Importar.
2. Popover de A/B con ajuste fino; quitar el editor permanente.
3. Velocidad: escalones grandes, «Subir sola», pulsación larga para ±1 %. Quitar ±5 y el deslizador en móvil (mantener en escritorio).
4. Crear bucle arrastrando sobre la onda; «Guardar este trozo» solo pide nombre.
5. Herramientas de la onda: dejar −, + y «Ver bucle/Ver todo» como un solo botón que alterna; «Seguir» automático (se desactiva al tocar la onda y vuelve solo).
6. Primer uso: canción de ejemplo y una sola pista contextual.

## Cómo comprobarlo (sin analítica)

- 5 tareas para 5–10 músicos, cronometradas, antes y después:
  1. Cargar una canción y repetir el estribillo.
  2. Bajarlo al 70 %.
  3. Ajustar el final del bucle para que no corte la última nota.
  4. Guardarlo como «Estribillo» y cargar otro trozo.
  5. Hacer que suba sola hasta el 100 %.
- Objetivo: media < 30 s por tarea y cero preguntas "¿esto qué hace?".
