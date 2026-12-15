<script setup lang="ts">
import { computed } from 'vue'
import { Play, Square } from 'lucide-vue-next'
import { player, training, setTrainingOption, startTraining, stopTraining } from '../stores/player'

const pct = computed(() => Math.round(player.rate * 100))
const start = computed(() => Math.min(training.startPct, training.targetPct))

/** Escalones de velocidad del plan: 60, 65, 70… hasta el objetivo. */
const ladder = computed(() => {
  const out: number[] = []
  for (let p = start.value; p < training.targetPct; p += training.stepPct) out.push(p)
  out.push(training.targetPct)
  return out
})
const showLadder = computed(() => ladder.value.length <= 16)
const progress = computed(() => {
  const span = training.targetPct - start.value
  return span > 0 ? Math.min(Math.max((pct.value - start.value) / span, 0), 1) : 1
})
const canStart = computed(() => player.status === 'ready' && player.b - player.a >= 0.05)

const status = computed(() => {
  if (training.finished) return `Conseguido: ${pct.value} %.`
  if (!training.active) return `Empieza al ${start.value} % y llega al ${training.targetPct} % en ${ladder.value.length - 1} subida${ladder.value.length - 1 === 1 ? '' : 's'}.`
  if (!player.playing) return 'En pausa. Dale a Play para seguir.'
  const left = training.every - training.reps
  return pct.value >= training.targetPct
    ? `Ya estás al ${pct.value} %.`
    : `Repetición ${training.reps + 1} de ${training.every} al ${pct.value} %. ${left === 1 ? 'En la siguiente' : `Dentro de ${left}`} pasa al ${Math.min(pct.value + training.stepPct, training.targetPct)} %.`
})

function onNum(key: 'startPct' | 'stepPct' | 'every' | 'targetPct', e: Event) {
  setTrainingOption(key, parseFloat((e.target as HTMLInputElement).value))
}
</script>

<template>
  <section class="plate" aria-labelledby="train-h">
    <div class="plate-head">
      <h2 id="train-h" class="legend">Entrenar</h2>
      <span class="legend-note">Sube la velocidad sola mientras repites el bucle</span>
    </div>

    <p class="plan">
      Empezar al
      <input class="field num tnum" type="number" inputmode="numeric" min="25" max="150" :value="training.startPct" :disabled="training.active" aria-label="Velocidad inicial en %" @change="onNum('startPct', $event)" />
      %, subir
      <input class="field num tnum" type="number" inputmode="numeric" min="1" max="50" :value="training.stepPct" :disabled="training.active" aria-label="Subida en %" @change="onNum('stepPct', $event)" />
      % cada
      <input class="field num tnum" type="number" inputmode="numeric" min="1" max="50" :value="training.every" :disabled="training.active" aria-label="Repeticiones entre subidas" @change="onNum('every', $event)" />
      {{ training.every === 1 ? 'repetición' : 'repeticiones' }} hasta el
      <input class="field num tnum" type="number" inputmode="numeric" min="25" max="150" :value="training.targetPct" :disabled="training.active" aria-label="Velocidad objetivo en %" @change="onNum('targetPct', $event)" />
      %.
    </p>

    <!-- Escalones del plan: los superados quedan rellenos -->
    <div v-if="showLadder" class="ladder" aria-hidden="true">
      <span v-for="p in ladder" :key="p" class="step tnum" :class="{ done: pct > p || (training.finished && pct >= p), now: pct === p && (training.active || training.finished) }">{{ p }}</span>
    </div>
    <div v-else class="bar" aria-hidden="true"><span :style="{ width: `${progress * 100}%` }" /></div>

    <div class="foot">
      <p class="status" aria-live="polite">{{ status }}</p>
      <button v-if="!training.active" class="key dark" :disabled="!canStart" @click="startTraining"><Play class="fill" /> Empezar</button>
      <button v-else class="key down" @click="stopTraining"><Square /> Parar</button>
    </div>
    <p v-if="!training.active" class="note">Usa el bucle activo y empieza desde A. Puedes seguir moviendo A y B mientras entrenas.</p>
  </section>
</template>

<style scoped>
.plan {
  margin: 0 0 16px;
  line-height: 2.5;
  color: var(--ink-2);
}
.num {
  width: 62px;
  height: 36px;
  text-align: center;
  color: var(--ink);
  font-size: 16px;
  font-variation-settings: 'wdth' 108;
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
.ladder {
  display: flex;
  gap: 3px;
  margin-bottom: 14px;
}
.step {
  flex: 1;
  min-width: 0;
  height: 30px;
  display: grid;
  place-items: center;
  border-radius: 4px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--ink-3);
  background: color-mix(in srgb, var(--ink) 6%, transparent);
  transition: background var(--t-base) var(--ease), color var(--t-base) var(--ease);
}
.step.done {
  background: var(--ink-2);
  color: var(--page);
}
.step.now {
  background: var(--ink);
  color: var(--page);
  box-shadow: inset 0 -3px 0 var(--led);
}
.bar {
  height: 8px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--ink) 8%, transparent);
  margin-bottom: 14px;
  overflow: hidden;
}
.bar span {
  display: block;
  height: 100%;
  background: var(--ink);
  transition: width var(--t-base) var(--ease);
}
.foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.status {
  margin: 0;
  font-size: 14px;
  color: var(--ink);
  max-width: 44ch;
}
.foot .key {
  flex: none;
  --h: 44px;
  padding: 0 16px;
}
.fill {
  fill: currentColor;
}
.note {
  margin: 10px 0 0;
  font-size: 13px;
  color: var(--ink-3);
}
</style>
