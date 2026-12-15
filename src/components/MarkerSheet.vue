<script setup lang="ts">
/** Ajuste fino de A o B: aparece al tocar el selector, no ocupa la pantalla siempre. */
import { computed } from 'vue'
import { Crosshair, ZoomIn } from 'lucide-vue-next'
import BottomSheet from './BottomSheet.vue'
import TimeField from './TimeField.vue'
import RepeatButton from './RepeatButton.vue'
import { player, nudge, markerHere, setMarkerTime, viewport } from '../stores/player'
import { ui } from '../stores/ui'
import { m } from '../i18n'

const which = computed(() => ui.marker ?? 'a')
const steps = [-100, -10, -1, 1, 10, 100]
const label = (ms: number) => (ms > 0 ? `+${ms}` : `−${-ms}`)
const time = computed(() => (which.value === 'a' ? player.a : player.b))
function zoomHere() {
  const t = time.value
  viewport.zoomTo(t - 0.3, t + 0.3, 0)
}
</script>

<template>
  <BottomSheet :open="ui.marker !== null" :modal="false" :title="m.marker.title" @close="ui.marker = null">
    <div class="keyrow which" role="radiogroup" :aria-label="m.marker.title">
      <button v-for="k in (['a', 'b'] as const)" :key="k" class="key small" :class="{ down: which === k }" role="radio" :aria-checked="which === k" @click="ui.marker = k">
        <span class="tag" :class="{ solid: k === 'a' }">{{ k.toUpperCase() }}</span>
      </button>
    </div>
    <div class="time">
      <TimeField :value="time" :label="m.loops.positionOf(which.toUpperCase())" @change="(t) => setMarkerTime(which, t)" />
      <span class="len tnum">{{ m.loops.lasts((player.b - player.a).toFixed(3)) }}</span>
    </div>
    <div class="nudges" role="group" :aria-label="m.loops.moveMs(which.toUpperCase())">
      <RepeatButton v-for="s in steps" :key="s" class="tnum" :title="`${label(s)} ms`" @step="nudge(which, s)">{{ label(s) }}</RepeatButton>
    </div>
    <p class="ms">ms</p>
    <div class="row">
      <button class="key small" :title="m.loops.hereTitle(which.toUpperCase(), which === 'a' ? 'I' : 'O')" @click="markerHere(which)"><Crosshair /> {{ m.marker.here }}</button>
      <button class="key small" @click="zoomHere"><ZoomIn /> {{ m.marker.zoom }}</button>
    </div>
  </BottomSheet>
</template>

<style scoped>
.which {
  width: 120px;
  margin-bottom: 14px;
}
.tag {
  display: inline-grid;
  place-items: center;
  width: 22px;
  height: 20px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 700;
  border: 1.5px solid currentColor;
}
.tag.solid {
  background: var(--ink);
  color: var(--page);
  border-color: var(--ink);
}
.time {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 12px;
}
.time :deep(.field) {
  width: 150px;
  font-size: 20px;
  height: 46px;
  font-variation-settings: 'wdth' 110;
}
.len {
  font-size: 13px;
  color: var(--ink-3);
}
.nudges {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 4px;
}
.nudges :deep(.key) {
  padding: 0;
  font-size: 13px;
  --h: 40px;
}
.ms {
  margin: 2px 0 12px;
  text-align: center;
  font-size: 12px;
  color: var(--ink-3);
}
.row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
</style>
