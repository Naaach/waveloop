<script setup lang="ts">
import { ref, watch } from 'vue'
import { formatTime, parseTime } from '../waveform/format'
const props = defineProps<{ value: number; label: string }>()
const emit = defineEmits<{ change: [t: number] }>()
const text = ref(formatTime(props.value))
const focused = ref(false)
watch(
  () => props.value,
  (v) => {
    if (!focused.value) text.value = formatTime(v)
  },
)
function commit() {
  const t = parseTime(text.value)
  if (t !== null) emit('change', t)
  text.value = formatTime(props.value)
}
</script>

<template>
  <input
    v-model="text"
    class="field tnum"
    inputmode="decimal"
    :aria-label="label"
    @focus="focused = true"
    @blur="focused = false; commit()"
    @keydown.enter="($event.target as HTMLInputElement).blur()"
  />
</template>
