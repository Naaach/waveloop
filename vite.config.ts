import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { GUIDES, SITE, appJsonLd, faqJsonLd, type Guide } from './src/guide'

// ---------- SEO: contenido estático y páginas de la guía ya renderizadas ----------

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const ld = (o: object) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`

/** Contenido de la guía en HTML (el mismo que pinta GuideView). */
function guideHtml(g: Guide) {
  const blocks = g.blocks
    .map(
      (b) =>
        `<h2>${esc(b.h)}</h2>` +
        (b.p ?? []).map((p) => `<p>${esc(p)}</p>`).join('') +
        (b.list ? `<ul>${b.list.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : '') +
        (b.steps ? `<ol>${b.steps.map((i) => `<li>${esc(i)}</li>`).join('')}</ol>` : ''),
    )
    .join('')
  const faq = `<h2>${esc(g.faqTitle)}</h2>` + g.faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')
  const other = GUIDES[g.lang === 'es' ? 'en' : 'es']
  return (
    `<main class="seo-static"><h1>${esc(g.h1)}</h1><p>${esc(g.intro)}</p><p><a href="/">${esc(g.cta)}</a></p>` +
    blocks +
    faq +
    `<p><a href="${other.path}" hreflang="${other.lang}">${esc(other.h1)}</a></p></main>`
  )
}

/** Portada sin JavaScript: qué es, qué hace y enlaces a la guía. */
function homeHtml() {
  const g = GUIDES.es
  const f = appJsonLd('es').featureList
  return (
    `<main class="seo-static"><h1>WaveLoop: bucles A/B y velocidad sin cambiar el tono</h1><p>${esc(g.intro)}</p>` +
    `<ul>${f.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` +
    `<p><a href="${GUIDES.es.path}" hreflang="es">${esc(GUIDES.es.h1)}</a> · <a href="${GUIDES.en.path}" hreflang="en">${esc(GUIDES.en.h1)}</a></p></main>`
  )
}

/** Cambia el valor de una etiqueta <meta> ya presente en index.html. */
function meta(html: string, attr: 'name' | 'property', key: string, value: string) {
  const re = new RegExp(`(<meta ${attr}="${key.replace(/[:.]/g, '\\$&')}" content=")[^"]*(")`)
  if (!re.test(html)) throw new Error(`index.html: falta <meta ${attr}="${key}">`)
  return html.replace(re, `$1${esc(value)}$2`)
}

function guidePage(base: string, g: Guide) {
  const url = `${SITE}${g.path}`
  const img = g.lang === 'es' ? `${SITE}/og.jpg` : `${SITE}/og-en.jpg`
  const alt = g.lang === 'es' ? 'Captura de WaveLoop: la onda de una canción con un bucle marcado entre A y B' : 'WaveLoop screenshot: a song waveform with a loop marked between A and B'
  // Sin los datos estructurados de la portada: la guía lleva los suyos
  let h = base.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '').replace('<html lang="es">', `<html lang="${g.lang}">`)
  h = h.replace(/<title>[^<]*<\/title>/, `<title>${esc(g.title)}</title>`)
  h = meta(h, 'name', 'description', g.description)
  for (const k of ['og:title', 'og:description']) h = meta(h, 'property', k, k.endsWith('title') ? g.title : g.description)
  for (const k of ['twitter:title', 'twitter:description']) h = meta(h, 'name', k, k.endsWith('title') ? g.title : g.description)
  h = meta(h, 'property', 'og:url', url)
  h = meta(h, 'property', 'og:type', 'article')
  h = meta(h, 'property', 'og:locale', g.lang === 'es' ? 'es_ES' : 'en_GB')
  h = meta(h, 'property', 'og:locale:alternate', g.lang === 'es' ? 'en_GB' : 'es_ES')
  h = meta(h, 'property', 'og:image', img)
  h = meta(h, 'name', 'twitter:image', img)
  h = meta(h, 'property', 'og:image:alt', alt)
  h = meta(h, 'name', 'twitter:image:alt', alt)
  h = h.replace(/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />`)
  const alts = [
    ...(['es', 'en'] as const).map((l) => `<link rel="alternate" hreflang="${l}" href="${SITE}${GUIDES[l].path}" />`),
    `<link rel="alternate" hreflang="x-default" href="${SITE}${GUIDES.es.path}" />`,
  ].join('')
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'WaveLoop', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: g.h1, item: url },
    ],
  }
  h = h.replace('</head>', `${alts}${ld(appJsonLd(g.lang))}${ld(faqJsonLd(g))}${ld(crumbs)}</head>`)
  return h.replace(/<div id="app">[\s\S]*?<\/div>/, `<div id="app">${guideHtml(g)}</div>`)
}

function sitemap() {
  const day = new Date().toISOString().slice(0, 10)
  const alt = (['es', 'en'] as const)
    .map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${SITE}${GUIDES[l].path}"/>`)
    .concat(`<xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${GUIDES.es.path}"/>`)
    .join('')
  const url = (path: string, prio: string, alts = '') =>
    `<url><loc>${SITE}${path}</loc><lastmod>${day}</lastmod><changefreq>monthly</changefreq><priority>${prio}</priority>${alts}</url>`
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
    [url('/', '1.0'), url(GUIDES.es.path, '0.8', alt), url(GUIDES.en.path, '0.8', alt), url('/legal', '0.3')].join('\n') +
    `\n</urlset>\n`
  )
}

function seo(): Plugin {
  let outDir = 'dist'
  return {
    name: 'waveloop-seo',
    apply: 'build',
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir)
    },
    transformIndexHtml: {
      order: 'post',
      handler: (html) => html.replace('<!--seo-static-->', homeHtml()).replace('</head>', `${ld(appJsonLd('es'))}</head>`),
    },
    writeBundle() {
      // index.html ya está escrito: de él salen las páginas de la guía.
      // Archivos planos (como-funciona.html): Cloudflare Pages los sirve en /como-funciona.
      const base = readFileSync(resolve(outDir, 'index.html'), 'utf8')
      for (const g of Object.values(GUIDES)) writeFileSync(resolve(outDir, `${g.path.slice(1)}.html`), guidePage(base, g))
      writeFileSync(resolve(outDir, 'sitemap.xml'), sitemap())
    },
  }
}

export default defineConfig({
  plugins: [
    vue(),
    seo(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'WaveLoop',
        short_name: 'WaveLoop',
        description: 'Marca un trozo de la canción, repítelo sin cortes y bájale la velocidad sin cambiar el tono. Todo en tu dispositivo.',
        lang: 'es',
        dir: 'ltr',
        id: '/',
        categories: ['music', 'education', 'utilities'],
        // Vista previa al instalar (Android/Chrome)
        ...({
          screenshots: [
            { src: '/screens/wide.png', sizes: '1280x760', type: 'image/png', form_factor: 'wide', label: 'Bucle A–B al 80 % sin cambiar el tono' },
            { src: '/screens/narrow.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow', label: 'Bucle A–B en el móvil' },
          ],
        } as object),
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        scope: '/',
        theme_color: '#e5e5e2',
        background_color: '#f2f2f0',
        // "Abrir con…" en escritorio (PWA instalada)
        ...({
          file_handlers: [{ action: '/', accept: { 'audio/*': ['.mp3', '.m4a', '.aac', '.wav', '.flac', '.ogg', '.opus'] } }],
          launch_handler: { client_mode: 'focus-existing' },
        } as object),
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,woff2,m4a}'],
        // La imagen para compartir solo la piden las redes, no hace falta guardarla sin conexión
        globIgnores: ['**/og.jpg', '**/og-en.jpg', 'screens/**', 'google*.html'],
        navigateFallback: '/index.html',
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
  worker: { format: 'es' },
  define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? '0.0.0') },
  build: { target: 'es2022' },
})
