import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'
import LibraryView from './views/LibraryView.vue'
import PlayerView from './views/PlayerView.vue'
import SettingsView from './views/SettingsView.vue'
import ShortcutsView from './views/ShortcutsView.vue'
import LegalView from './views/LegalView.vue'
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
    // Rutas en inglés
    { path: '/settings', redirect: '/ajustes' },
    { path: '/shortcuts', redirect: '/atajos' },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
})
function setTitle() {
  const key = router.currentRoute.value.meta.title as 'settings' | 'shortcuts' | 'legal' | undefined
  document.title = key ? `${m.value.footer[key]} · WaveLoop` : 'WaveLoop'
}
router.afterEach(setTitle)
watch(m, setTitle)

createApp(App).use(router).mount('#app')

// Depuración: ?debug expone el motor en la consola.
if (new URLSearchParams(location.search).has('debug')) {
  void Promise.all([import('./engine/AudioEngine'), import('./stores/player')]).then(([e, p]) => {
    ;(window as unknown as Record<string, unknown>).__waveloop = { engine: e.engine, player: p.player, viewport: p.viewport }
  })
}
