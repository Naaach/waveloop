# WaveLoop

Reproductor para practicar música: bucle A/B exacto, **bajar la velocidad sin cambiar el tono** (100 → 90 → 80…) y, si quieres, **cambiar la afinación de referencia** (La 440 → 432, 442…) sin tocar el tempo. PWA instalable que funciona sin conexión; las canciones se guardan en el dispositivo.

La especificación completa está en [SPEC.md](./SPEC.md).

Idiomas: español e inglés (`src/i18n/`). Datos del aviso legal: `src/legal.ts`.

## Desarrollo

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # tests unitarios (regla, viewport, picos, formato)
npm run build      # comprueba tipos y genera dist/
npm run preview    # sirve dist/ como en producción
```

Requiere Node 22 (ver `.nvmrc`). Añade `?debug` a la URL para tener `window.__waveloop` (motor, estado y viewport) en la consola.

## Estructura

| Carpeta | Qué hay |
|---|---|
| `src/engine/` | Motor de audio sin Vue: Signalsmith Stretch (WASM + AudioWorklet), modelo de tiempo del cabezal, cruces por cero |
| `src/waveform/` | Viewport con zoom suave, pirámide de picos, regla adaptativa, formato de tiempos |
| `src/workers/` | Cálculo de picos fuera del hilo principal |
| `src/data/` | IndexedDB (canciones, bucles, estado por canción) y formato `.waveloop.json` |
| `src/stores/` | Estado de la app (canción abierta, bucles, velocidad, afinación) |
| `src/components/`, `src/views/` | Interfaz |

## Despliegue en Cloudflare Pages

1. Cloudflare → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** → repo `waveloop`.
2. Configuración de build:
   - Framework preset: **None** (o Vite)
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Variable de entorno: `NODE_VERSION` = `22`
3. **Save and Deploy**. Cada push a `main` publica; cada rama tiene su URL de preview.
4. Dominio: en el proyecto → **Custom domains** → **Set up a custom domain** → `waveloop.nachodiaz.es`. Como el DNS de `nachodiaz.es` está en Cloudflare, crea solo el CNAME y el certificado.

Al compartir el enlace, `index.html` trae las etiquetas Open Graph y de X/Twitter con la imagen `public/og.png` (1200×630). Las URL de esas etiquetas apuntan a `https://waveloop.nachodiaz.es/`: si cambia el dominio, cámbialas ahí. Para comprobar la vista previa: [opengraph.xyz](https://www.opengraph.xyz/) o el inspector de publicaciones de Facebook/LinkedIn (borra su caché si ya se compartió antes).

`public/_headers` ya configura la caché (assets inmutables, `index.html` y `sw.js` sin caché). Las rutas tipo `/song/…` funcionan sin configurar nada: Pages sirve `index.html` cuando no hay `404.html`.

## Atajos (escritorio)

Dentro de la app, en Atajos de teclado (o pulsando `?`). Resumen: `Espacio` reproducir/pausa · `I`/`O` A/B en el cursor · `L` repetir A–B · `Intro` ir a A · `←/→` saltar · `↑/↓` velocidad ±1 % (`Mayús` ±5 %) · `0` 100 % · `+`/`−` zoom · `Z` ver bucle · `Mayús+Z` ver todo
