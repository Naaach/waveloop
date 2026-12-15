import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'
import LibraryView from './views/LibraryView.vue'
import PlayerView from './views/PlayerView.vue'
import './styles/tokens.css'
import './styles/base.css'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: LibraryView },
    { path: '/song/:id', component: PlayerView, props: true },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

createApp(App).use(router).mount('#app')

// Depuración: ?debug expone el motor en la consola.
if (new URLSearchParams(location.search).has('debug')) {
  void Promise.all([import('./engine/AudioEngine'), import('./stores/player')]).then(([e, p]) => {
    ;(window as unknown as Record<string, unknown>).__waveloop = { engine: e.engine, player: p.player, viewport: p.viewport }
  })
}
