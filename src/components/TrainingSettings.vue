<script setup lang="ts">
import { computed } from 'vue'
import { training, setTrainingOption } from '../stores/player'
import { m } from '../i18n'

const start = computed(() => Math.min(training.startPct, training.targetPct))
/** Escalones del plan: 60, 65, 70… hasta el objetivo. */
const ladder = computed(() => {
  const out: number[] = []
  for (let p = start.value; p < training.targetPct; p += training.stepPct) out.push(p)
  out.push(training.targetPct)
  return out
})
function onNum(key: 'startPct' | 'stepPct' | 'every' | 'targetPct', e: Event) {
  setTrainingOption(key, parseFloat((e.target as HTMLInputElement).value))
}
</script>

<template>
  <div class="train">
    <p class="plan">
      {{ m.training.startAt }}
      <input class="field num tnum" type="number" inputmode="numeric" min="25" max="150" :value="training.startPct" :disabled="training.active" :aria-label="m.training.startAria" @change="onNum('startPct', $event)" />
      {{ m.training.rise }}
      <input class="field num tnum" type="number" inputmode="numeric" min="1" max="50" :value="training.stepPct" :disabled="training.active" :aria-label="m.training.stepAria" @change="onNum('stepPct', $event)" />
      {{ m.training.every }}
      <input class="field num tnum" type="number" inputmode="numeric" min="1" max="50" :value="training.every" :disabled="training.active" :aria-label="m.training.everyAria" @change="onNum('every', $event)" />
      {{ m.training.reps(training.every) }} {{ m.training.until }}
      <input class="field num tnum" type="number" inputmode="numeric" min="25" max="150" :value="training.targetPct" :disabled="training.active" :aria-label="m.training.targetAria" @change="onNum('targetPct', $event)" />
      {{ m.training.end }}
    </p>
    <p class="summary">{{ m.training.plan(start, training.targetPct, ladder.length - 1) }}</p>
  </div>
</template>

<style scoped>
.plan {
  margin: 0 0 8px;
  line-height: 2.5;
  color: var(--ink-2);
}
.num {
  width: 62px;
  height: 36px;
  text-align: center;
  color: var(--ink);
  font-size: 16px;
  margin: 0 2px;
  -moz-appearance: textfield;
}
.num::-webkit-inner-spin-button,
.num::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
.num:disabled {
  opacity: 0.6;
}
.summary {
  margin: 0;
  font-size: 13px;
  color: var(--ink-3);
}
</style>
