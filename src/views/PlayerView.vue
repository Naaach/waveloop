<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'
import { useRouter } from 'vue-router'
import { player, openSong, closeSong } from '../stores/player'
import { engine } from '../engine/AudioEngine'
import { usePlayerShortcuts } from '../composables/useShortcuts'
import WaveformView from '../components/WaveformView.vue'
import TransportBar from '../components/TransportBar.vue'
import LoopPanel from '../components/LoopPanel.vue'
import SpeedPanel from '../components/SpeedPanel.vue'
import TuningPanel from '../components/TuningPanel.vue'
import Icon from '../components/Icon.vue'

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
      <button class="btn ghost" aria-label="Volver a la biblioteca" @click="router.push('/')"><Icon name="back" /></button>
      <h1 class="title" :title="player.song?.title">{{ player.song?.title ?? '' }}</h1>
      <span class="spacer" />
    </header>

    <div v-if="player.suspended" class="banner" role="button" @click="engine.resume()">El audio está en pausa por el sistema. Toca aquí para reanudarlo.</div>

    <div v-if="player.status === 'error'" class="card error">
      <p>{{ player.error }}</p>
      <button class="btn" @click="router.push('/')">Volver a la biblioteca</button>
    </div>

    <template v-else>
      <WaveformView />
      <div class="grid">
        <div class="col">
          <TransportBar />
          <LoopPanel />
        </div>
        <div class="col">
          <SpeedPanel />
          <TuningPanel />
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.player {
  max-width: 1200px;
  margin: 0 auto;
  padding: max(8px, env(safe-area-inset-top)) 12px calc(24px + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.top {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 48px;
}
.title {
  margin: 0;
  font-size: 17px;
  font-weight: 620;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
  text-align: center;
}
.spacer {
  width: 40px;
}
.banner {
  padding: 10px 14px;
  border-radius: 10px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 14px;
  cursor: pointer;
}
.error {
  text-align: center;
}
.grid {
  display: grid;
  gap: 12px;
}
.col {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}
@media (min-width: 900px) {
  .player {
    padding-left: 20px;
    padding-right: 20px;
  }
  .grid {
    grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
    align-items: start;
  }
}
</style>
