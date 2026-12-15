<script setup lang="ts">
/** Interruptor deslizante, como los selectores HOLD/DOLBY de un Walkman. */
const model = defineModel<boolean>({ required: true })
defineProps<{ label: string }>()
</script>

<template>
  <button class="switch" role="switch" :aria-checked="model" :aria-label="label" :class="{ on: model }" @click="model = !model">
    <span class="thumb" />
  </button>
</template>

<style scoped>
.switch {
  position: relative;
  flex: none;
  width: 54px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: var(--groove);
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.25);
  touch-action: manipulation;
}
.switch::after {
  /* marca roja al activarse, como el piloto */
  content: '';
  position: absolute;
  left: 8px;
  top: 50%;
  width: 6px;
  height: 6px;
  margin-top: -3px;
  border-radius: 50%;
  background: var(--led);
  opacity: 0;
  transition: opacity var(--t-base) var(--ease);
}
.switch.on::after {
  opacity: 1;
}
.thumb {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 24px;
  height: 22px;
  border-radius: 4px;
  border: 1px solid var(--key-edge);
  background: repeating-linear-gradient(90deg, var(--key-top) 0 3px, var(--key-bottom) 3px 5px);
  box-shadow: 0 1px 0 var(--key-depth);
  transition: transform var(--t-base) var(--ease);
}
.switch.on .thumb {
  transform: translateX(24px);
}
</style>
