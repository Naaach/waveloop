<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ChevronLeft, SlidersHorizontal } from 'lucide-vue-next'
import { player, openSong, closeSong } from '../stores/player'
import { engine } from '../engine/AudioEngine'
import { usePlayerShortcuts } from '../composables/useShortcuts'
import WaveformView from '../components/WaveformView.vue'
import TransportBar from '../components/TransportBar.vue'
import LoopPanel from '../components/LoopPanel.vue'
import SpeedPanel from '../components/SpeedPanel.vue'
import MoreSheet from '../components/MoreSheet.vue'
import { track } from '../analytics'
import MarkerSheet from '../components/MarkerSheet.vue'
import SiteFooter from '../components/SiteFooter.vue'
import { m } from '../i18n'
import { ui } from '../stores/ui'

const props = defineProps<{ id: string }>()
const router = useRouter()
const moreOpen = ref(false)
function openMore() {
  moreOpen.value = true
  track('more-open')
}

watch(
  () => props.id,
  (id) => void openSong(id),
  { immediate: true },
)
onBeforeUnmount(closeSong)
usePlayerShortcuts()
</script>

<template>
  <div class="player">
    <header class="top">
      <button class="flat back" :aria-label="m.player.backToSongs" @click="router.push('/')"><ChevronLeft /> {{ m.player.songs }}</button>
    </header>

    <div v-if="player.status === 'error'" class="plate error">
      <p>{{ player.error === 'notFound' ? m.player.notFound : m.player.decodeError }}</p>
      <button class="key" @click="router.push('/')">{{ m.player.backToSongs }}</button>
    </div>

    <template v-else>
      <!-- La carcasa: ventana de la cinta, contador y teclas -->
      <div class="shell">
        <div class="shell-top">
          <span class="brand">WaveLoop</span>
          <h1 class="title" :title="player.song?.title">{{ player.song?.title ?? '' }}</h1>
        </div>
        <div v-if="player.suspended" class="banner" role="button" @click="engine.resume()">{{ m.player.suspended }}</div>
        <WaveformView />
        <div class="grip" aria-hidden="true" />
        <TransportBar />
      </div>

      <div class="panels">
        <SpeedPanel />
        <LoopPanel />
      </div>
      <SiteFooter />
      <!-- Botón flotante: siempre a mano, abajo a la derecha (donde llega el pulgar) -->
      <Transition name="fab">
        <button v-if="!moreOpen && ui.marker === null" class="fab" :aria-label="m.more.title" :title="m.more.title" @click="openMore">
          <SlidersHorizontal /><span>{{ m.more.open }}</span>
        </button>
      </Transition>
      <MoreSheet :open="moreOpen" @close="moreOpen = false" />
      <MarkerSheet />
    </template>
  </div>
</template>

<style scoped>
.player {
  max-width: 1180px;
  margin: 0 auto;
  /* abajo, sitio para el botón flotante */
  padding: max(6px, env(safe-area-inset-top)) 12px calc(96px + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 44px;
}
.back {
  margin-left: -6px;
}
.fab {
  position: fixed;
  right: calc(16px + env(safe-area-inset-right));
  bottom: calc(16px + env(safe-area-inset-bottom));
  z-index: 50;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 56px;
  padding: 0 22px 0 18px;
  border: none;
  border-radius: 28px;
  background: var(--ink);
  color: var(--page);
  font: inherit;
  font-size: 16px;
  font-weight: 650;
  font-variation-settings: 'wdth' 112;
  cursor: pointer;
  box-shadow: 0 10px 24px -8px rgba(0, 0, 0, 0.45), 0 2px 6px rgba(0, 0, 0, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.12);
  transition: transform var(--t-fast) var(--ease), box-shadow var(--t-fast) var(--ease);
}
.fab svg {
  width: 22px;
  height: 22px;
}
.fab:hover {
  transform: translateY(-1px);
}
.fab:active {
  transform: translateY(1px) scale(0.98);
  box-shadow: 0 4px 12px -6px rgba(0, 0, 0, 0.45);
}
.fab:focus-visible {
  outline: 3px solid var(--led);
  outline-offset: 3px;
}
.fab-enter-active,
.fab-leave-active {
  transition: transform var(--t-base) var(--ease), opacity var(--t-base) linear;
}
.fab-enter-from,
.fab-leave-to {
  transform: translateY(16px) scale(0.9);
  opacity: 0;
}
.shell {
  background: var(--shell);
  border-radius: var(--r-shell);
  padding: 16px 14px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  box-shadow: inset 0 1px 0 var(--shell-light), 0 0 0 1px var(--shell-edge), 0 18px 40px -24px rgba(0, 0, 0, 0.35);
}
.shell-top {
  display: flex;
  align-items: baseline;
  gap: 14px;
  padding: 0 6px;
  min-width: 0;
}
/* Logotipo serigrafiado, ancho e inclinado como en los aparatos de los 80 */
.brand {
  font-size: 17px;
  font-weight: 800;
  font-style: italic;
  font-variation-settings: 'wdth' 125;
  letter-spacing: -0.01em;
  flex: none;
}
.title {
  margin: 0;
  font-size: 15px;
  font-weight: 450;
  color: var(--ink-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
.grip {
  height: 6px;
  margin: 0 30%;
  border-radius: 3px;
  background: repeating-linear-gradient(90deg, var(--shell-edge) 0 2px, transparent 2px 6px);
  opacity: 0.9;
}
.banner {
  padding: 10px 14px;
  border-radius: 10px;
  background: var(--ink);
  color: var(--page);
  font-size: 14px;
  cursor: pointer;
}
.error {
  text-align: center;
}
.panels {
  display: grid;
  gap: 14px;
}
@media (min-width: 920px) {
  .player {
    padding-left: 24px;
    padding-right: 24px;
  }
  .shell {
    padding: 20px 20px 24px;
  }
  .panels {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
    align-items: start;
  }
}
</style>
