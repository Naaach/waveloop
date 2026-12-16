/**
 * Estadísticas de uso con Umami (sin cookies ni datos personales).
 *
 * - El script de Umami se carga con `defer` en index.html, solo cuenta en el dominio
 *   principal (`data-domains`) y no manda nada por su cuenta (`data-auto-track="false"`):
 *   todo pasa por aquí.
 * - Las páginas se envían con la ruta normalizada: /song/<id> llega como /song, así el
 *   identificador de cada canción nunca sale del dispositivo.
 * - Nunca se envían nombres de canciones, de bucles ni de archivos: solo acciones,
 *   formatos y cifras redondeadas.
 * - Si la persona lo desactiva en Ajustes, no se envía nada.
 */
import { watch } from 'vue'
import { settings } from './stores/settings'

/** Dominios donde se cuenta (en local y en las vistas previas de Cloudflare, no). */
export const ANALYTICS_HOSTS = ['waveloop.nachodiaz.es']

type Data = Record<string, string | number | boolean>
type Umami = { track: (a?: unknown, b?: Data) => void }

/** Todos los eventos, en un solo sitio (así el panel de Umami no se llena de variantes). */
export type EventName =
  // Canciones
  | 'song-add' // { source: picker|drop|open-with|demo, format, minutes }
  | 'song-error' // { reason: notFound|decode|save }
  | 'song-first-play' // primera reproducción tras abrir una canción
  // Bucles
  | 'loop-mark' // marcar un trozo sobre la onda { input: mouse|touch, seconds }
  | 'loop-save' // { total }
  | 'loop-update' // Guardar cambios de un bucle guardado
  | 'loop-revert' // Deshacer cambios
  | 'loop-switch' // elegir otro bucle guardado
  | 'loop-rename'
  | 'loop-delete'
  | 'loop-toggle' // { on }
  | 'loops-export' // { count }
  | 'loops-import' // { ok, count }
  | 'marker-fine' // abrir el ajuste fino de A o B { marker }
  // Velocidad y afinación
  | 'speed-change' // { pct, via: step|plusminus|keyboard }
  | 'auto-speed-start' // { from, step, every, target }
  | 'auto-speed-stop' // { at }
  | 'auto-speed-finish' // { loops }
  | 'tuning-change' // { hz }
  // Interfaz
  | 'more-open'
  | 'training-settings' // engranaje de la tarjeta de velocidad
  | 'shortcut' // { key } (una vez por tecla y sesión)
  | 'zoom-loop' // «Ver A–B»
  | 'guide-cta' // botón «Abrir WaveLoop» de la guía { lang }
  | 'outbound' // enlace a nachodiaz.es { where }
  // Ajustes y app
  | 'language-change' // { to }
  | 'theme-change' // { to }
  | 'setting-change' // { key, value }
  | 'library-export'
  | 'data-delete'
  | 'app-installed'
  | 'app-update'

const umami = () => (window as unknown as { umami?: Umami }).umami
const allowed = () => ANALYTICS_HOSTS.includes(location.hostname) && settings.analytics

// El script llega con `defer` y puede cargar después que la app: guardar hasta entonces.
const queue: Array<(u: Umami) => void> = []
function send(fn: (u: Umami) => void) {
  if (!allowed()) return
  const u = umami()
  if (u) fn(u)
  else if (queue.length < 50) queue.push(fn)
}
function flush() {
  const u = umami()
  if (!u || !allowed()) return void (queue.length = 0)
  for (const fn of queue.splice(0)) fn(u)
}
document.querySelector('script[data-website-id]')?.addEventListener('load', flush)
// Por si ya había cargado antes de que este módulo se evaluara
queueMicrotask(flush)

/** Evento con datos opcionales. */
export function track(name: EventName, data?: Data) {
  send((u) => u.track(name, data))
}

const once = new Set<string>()
/** Igual que track, pero como mucho una vez por sesión para esa clave. */
export function trackOnce(key: string, name: EventName, data?: Data) {
  if (once.has(key)) return
  once.add(key)
  track(name, data)
}

const timers = new Map<string, number>()
/**
 * Para controles que cambian muchas veces seguidas (mantener pulsado −/+, flechas):
 * solo se manda el valor final, cuando dejan de tocarse.
 */
export function trackSettled(key: string, name: EventName, data: () => Data, ms = 1200) {
  const prev = timers.get(key)
  if (prev !== undefined) clearTimeout(prev)
  timers.set(
    key,
    window.setTimeout(() => {
      timers.delete(key)
      track(name, data())
    }, ms),
  )
}

/** Ruta sin identificadores: /song/1234 → /song. */
export const cleanPath = (path: string) => path.replace(/^\/song\/[^/]+/, '/song')

/** Página vista (la llama el router en cada cambio de página). */
export function trackPage(path: string, title: string) {
  send((u) => u.track((props: Record<string, unknown>) => ({ ...props, url: cleanPath(path), title })))
}

/** Duración redondeada para no mandar cifras exactas. */
export function minutesBucket(seconds: number) {
  const min = seconds / 60
  return min < 1 ? '<1' : min < 3 ? '1-3' : min < 5 ? '3-5' : min < 10 ? '5-10' : '10+'
}
export function secondsBucket(seconds: number) {
  return seconds < 2 ? '<2' : seconds < 5 ? '2-5' : seconds < 10 ? '5-10' : seconds < 30 ? '10-30' : '30+'
}
export const fileFormat = (name: string) => (name.split('.').pop() ?? '').toLowerCase().slice(0, 8) || 'unknown'

// ---------- Ajustes y app ----------

watch(
  () => settings.locale,
  (to) => track('language-change', { to }),
)
watch(
  () => settings.theme,
  (to) => track('theme-change', { to }),
)
for (const key of ['motion', 'skipSeconds', 'prerender', 'followByDefault', 'snapByDefault'] as const) {
  watch(
    () => settings[key],
    (value) => track('setting-change', { key, value }),
  )
}
// Al desactivar las estadísticas no se manda nada más (tampoco ese cambio)
watch(
  () => settings.analytics,
  (on) => {
    if (!on) queue.length = 0
  },
)
window.addEventListener('appinstalled', () => track('app-installed'))
