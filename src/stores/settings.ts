import { reactive, watch } from 'vue'

/** Ajustes de la app. Se guardan en este navegador (localStorage), nunca en un servidor. */
export interface Settings {
  locale: 'es' | 'en'
  theme: 'auto' | 'light' | 'dark'
  motion: 'auto' | 'reduce'
  skipSeconds: 2 | 5 | 10
  prerender: boolean
  followByDefault: boolean
  snapByDefault: boolean
  /** Ya se ha visto la pista de «arrastra sobre la onda». */
  seenHint: boolean
  /** Estadísticas de uso anónimas (Umami, sin cookies). */
  analytics: boolean
}

const DEFAULTS: Settings = {
  locale: (navigator.languages?.length ? navigator.languages : [navigator.language]).some((l) => l?.toLowerCase().startsWith('es')) ? 'es' : 'en',
  theme: 'auto',
  motion: 'auto',
  skipSeconds: 5,
  prerender: true,
  followByDefault: true,
  snapByDefault: true,
  seenHint: false,
  analytics: true,
}
const KEY = 'waveloop.settings'

function load(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return { ...DEFAULTS }
  }
}

export const settings = reactive<Settings>(load())

const systemReduced = matchMedia('(prefers-reduced-motion: reduce)')
/** ¿Hay que reducir el movimiento? (ajuste de la app o del sistema) */
export const reduceMotion = () => settings.motion === 'reduce' || systemReduced.matches

function applyToDocument() {
  const root = document.documentElement
  if (settings.theme === 'auto') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', settings.theme)
  if (settings.motion === 'reduce') root.setAttribute('data-motion', 'reduce')
  else root.removeAttribute('data-motion')
  const dark = settings.theme === 'dark' || (settings.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', dark ? '#171718' : '#f2f2f0'))
  // El canvas lee los colores de los tokens: avisar del cambio
  window.dispatchEvent(new Event('waveloop:theme'))
}

applyToDocument()
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyToDocument)
watch(
  settings,
  (s) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(s))
    } catch {
      /* almacenamiento no disponible */
    }
    applyToDocument()
  },
  { deep: true },
)

export function resetSettings() {
  // El idioma elegido se mantiene
  Object.assign(settings, { ...DEFAULTS, locale: settings.locale })
}
