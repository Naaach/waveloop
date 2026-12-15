<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ChevronLeft } from 'lucide-vue-next'
import { player, openSong, closeSong } from '../stores/player'
import { engine } from '../engine/AudioEngine'
import { usePlayerShortcuts } from '../composables/useShortcuts'
import WaveformView from '../components/WaveformView.vue'
import TransportBar from '../components/TransportBar.vue'
import LoopPanel from '../components/LoopPanel.vue'
import SpeedPanel from '../components/SpeedPanel.vue'
import TuningPanel from '../components/TuningPanel.vue'
import TrainingPanel from '../components/TrainingPanel.vue'
import SiteFooter from '../components/SiteFooter.vue'
import { m } from '../i18n'

const props = defineProps<{ id: string }>()
const router = useRouter()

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
        <SpeedPanel class="p-speed" />
        <LoopPanel class="p-loop" />
        <TrainingPanel class="p-train" />
        <TuningPanel class="p-tune" />
      </div>
      <SiteFooter />
    </template>
  </div>
</template>

<style scoped>
.player {
  max-width: 1180px;
  margin: 0 auto;
  padding: max(6px, env(safe-area-inset-top)) 12px calc(28px + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.top {
  display: flex;
  align-items: center;
  min-height: 44px;
}
.back {
  margin-left: -6px;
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
  grid-template-areas: 'speed' 'loop' 'train' 'tune';
}
.p-speed {
  grid-area: speed;
}
.p-loop {
  grid-area: loop;
}
.p-tune {
  grid-area: tune;
}
.p-train {
  grid-area: train;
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
    grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
    grid-template-areas: 'loop speed' 'loop train' 'loop tune';
    grid-template-rows: auto auto 1fr;
    align-items: start;
  }
}
</style>
