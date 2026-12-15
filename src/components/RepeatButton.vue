<script setup lang="ts">
/** Botón que repite la acción al mantenerlo pulsado, acelerando. */
import { onBeforeUnmount } from 'vue'
const emit = defineEmits<{ step: [] }>()
let timer: number | null = null
let count = 0
function start(e: PointerEvent) {
  if (e.button !== 0) return
  emit('step')
  count = 0
  const loop = (delay: number) => {
    timer = window.setTimeout(() => {
      emit('step')
      count++
      loop(Math.max(40, delay * 0.8))
    }, delay)
  }
  loop(380)
}
function stop() {
  if (timer !== null) clearTimeout(timer)
  timer = null
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    emit('step')
  }
}
onBeforeUnmount(stop)
</script>

<template>
  <button class="btn small" @pointerdown="start" @pointerup="stop" @pointerleave="stop" @pointercancel="stop" @keydown="onKey" @contextmenu.prevent>
    <slot />
  </button>
</template>
