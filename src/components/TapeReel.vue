<script setup lang="ts">
/**
 * Bobina de cinta. `fill` (0–1) es cuánta cinta tiene enrollada; gira más
 * deprisa cuanto menos cinta tiene, como una de verdad a velocidad lineal constante.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps<{ fill: number; spinning: boolean; rate: number }>()
const HUB = 11
const MAX = 30
const radius = computed(() => Math.sqrt(HUB * HUB + (MAX * MAX - HUB * HUB) * Math.min(Math.max(props.fill, 0), 1)))
const hub = ref<SVGGElement>()
let angle = 0
let raf = 0
let last = 0
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

function frame(ts: number) {
  raf = requestAnimationFrame(frame)
  const dt = last ? Math.min(ts - last, 64) / 1000 : 0
  last = ts
  if (!props.spinning || reduced.matches) return
  // Velocidad lineal de cinta ≈ 48 px/s a 100 %
  angle = (angle + ((48 * props.rate) / radius.value) * dt * (180 / Math.PI)) % 360
  hub.value?.setAttribute('transform', `rotate(${angle.toFixed(2)})`)
}
onMounted(() => (raf = requestAnimationFrame(frame)))
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <svg class="reel" viewBox="-32 -32 64 64" aria-hidden="true">
    <circle r="31.5" class="well" />
    <circle :r="radius" class="tape" />
    <g ref="hub">
      <circle :r="HUB" class="hub" />
      <path v-for="k in 6" :key="k" :transform="`rotate(${k * 60})`" d="M -1.6 -11 L 1.6 -11 L 1.2 -6.5 L -1.2 -6.5 Z" class="tooth" />
      <circle r="4.2" class="axle" />
    </g>
  </svg>
</template>

<style scoped>
.reel {
  width: 64px;
  height: 64px;
  flex: none;
}
.well {
  fill: var(--reel-well);
  stroke: var(--shell-edge);
  stroke-width: 1;
}
.tape {
  fill: var(--tape);
  stroke: var(--tape-sheen);
  stroke-width: 0.8;
  transition: r 400ms var(--ease);
}
.hub {
  fill: #f3f3f0;
  stroke: rgba(0, 0, 0, 0.25);
  stroke-width: 0.6;
}
.tooth {
  fill: var(--tape);
}
.axle {
  fill: var(--tape);
}
</style>
