import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'
import LibraryView from './views/LibraryView.vue'
import PlayerView from './views/PlayerView.vue'
import SettingsView from './views/SettingsView.vue'
import ShortcutsView from './views/ShortcutsView.vue'
import LegalView from './views/LegalView.vue'
import GuideView from './views/GuideView.vue'
import { settings } from './stores/settings'
import { GUIDES } from './guide'
import { guideAlternates, setHead } from './seo'
import { trackPage } from './analytics'
import './stores/settings'
import { watch } from 'vue'
import { m } from './i18n'
import './styles/tokens.css'
import './styles/base.css'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: LibraryView },
    { path: '/song/:id', component: PlayerView, props: true },
    { path: '/ajustes', component: SettingsView, meta: { title: 'settings' } },
    { path: '/atajos', component: ShortcutsView, meta: { title: 'shortcuts' } },
    { path: '/legal', component: LegalView, meta: { title: 'legal' } },
    // Guía: una URL por idioma (la dirección manda sobre el idioma elegido)
    { path: GUIDES.es.path, component: GuideView, meta: { guide: 'es' } },
    { path: GUIDES.en.path, component: GuideView, meta: { guide: 'en' } },
    // Rutas en inglés
    { path: '/settings', redirect: '/ajustes' },
    { path: '/shortcuts', redirect: '/atajos' },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
})
// Entrar en la guía por su dirección pone ese idioma
router.beforeEach((to) => {
  const lang = to.meta.guide as 'es' | 'en' | undefined
  if (lang && settings.locale !== lang) settings.locale = lang
})
// Y cambiar de idioma estando en la guía lleva a su dirección en ese idioma
watch(
  () => settings.locale,
  (l) => {
    const cur = router.currentRoute.value
    if (cur.meta.guide && cur.meta.guide !== l) void router.replace(GUIDES[l].path)
  },
)

function updateHead() {
  const r = router.currentRoute.value
  const M = m.value
  const lang = settings.locale
  const guide = r.meta.guide as 'es' | 'en' | undefined
  if (guide) {
    const g = GUIDES[guide]
    setHead({ title: g.title, description: g.description, path: g.path, lang: guide, alternates: guideAlternates })
  } else if (r.path === '/') {
    setHead({ title: M.seo.homeTitle, description: M.seo.homeDescription, path: '/', lang })
  } else {
    const key = r.meta.title as 'settings' | 'shortcuts' | 'legal' | undefined
    // Solo el aviso legal se indexa; canciones, ajustes y atajos no
    setHead({
      title: key ? `${M.footer[key]} · WaveLoop` : 'WaveLoop',
      description: M.seo.homeDescription,
      path: key === 'legal' ? '/legal' : undefined,
      lang,
    })
  }
}
router.afterEach((to) => {
  updateHead()
  trackPage(to.path, document.title)
})
watch(m, updateHead)

createApp(App).use(router).mount('#app')

// Depuración: ?debug expone el motor en la consola.
if (new URLSearchParams(location.search).has('debug')) {
  void Promise.all([import('./engine/AudioEngine'), import('./stores/player')]).then(([e, p]) => {
    ;(window as unknown as Record<string, unknown>).__waveloop = { engine: e.engine, player: p.player, viewport: p.viewport }
  })
}
