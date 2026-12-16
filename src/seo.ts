/**
 * Cabecera de cada página: título, descripción, canónica, idiomas alternativos e
 * indexación. Las páginas de canción, ajustes y atajos no se indexan: no tienen nada
 * que buscar (las canciones solo existen en el dispositivo de cada persona).
 */
import { GUIDES, SITE } from './guide'

export interface Head {
  title: string
  description: string
  /** Ruta canónica; sin ella, la página no se indexa. */
  path?: string
  lang: 'es' | 'en'
  /** Versiones en otros idiomas de la misma página. */
  alternates?: { lang: string; path: string }[]
}

function setMeta(attr: 'name' | 'property', key: string, value: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.content = value
}

function setLink(rel: string, href: string | null, hreflang?: string) {
  const sel = hreflang ? `link[rel="${rel}"][hreflang="${hreflang}"]` : `link[rel="${rel}"]:not([hreflang])`
  const el = document.head.querySelector<HTMLLinkElement>(sel)
  if (!href) return el?.remove()
  if (el) el.href = href
  else {
    const n = document.createElement('link')
    n.rel = rel
    if (hreflang) n.hreflang = hreflang
    n.href = href
    document.head.appendChild(n)
  }
}

export function setHead(h: Head) {
  document.title = h.title
  setMeta('name', 'description', h.description)
  setMeta('property', 'og:title', h.title)
  setMeta('property', 'og:description', h.description)
  setMeta('name', 'twitter:title', h.title)
  setMeta('name', 'twitter:description', h.description)
  setMeta('property', 'og:locale', h.lang === 'es' ? 'es_ES' : 'en_GB')
  setMeta('property', 'og:locale:alternate', h.lang === 'es' ? 'en_GB' : 'es_ES')
  const img = h.lang === 'es' ? `${SITE}/og.jpg` : `${SITE}/og-en.jpg`
  setMeta('property', 'og:image', img)
  setMeta('name', 'twitter:image', img)
  setMeta('name', 'robots', h.path ? 'index, follow, max-image-preview:large' : 'noindex, follow')
  const url = `${SITE}${h.path ?? '/'}`
  setMeta('property', 'og:url', url)
  setLink('canonical', h.path ? url : null)
  // hreflang: quitar los anteriores y poner los de esta página
  document.head.querySelectorAll('link[rel="alternate"][hreflang]').forEach((n) => n.remove())
  for (const a of h.alternates ?? []) setLink('alternate', `${SITE}${a.path}`, a.lang)
}

/** Alternativas de idioma de la guía (para las dos versiones). */
export const guideAlternates = [
  { lang: 'es', path: GUIDES.es.path },
  { lang: 'en', path: GUIDES.en.path },
  { lang: 'x-default', path: GUIDES.es.path },
]
