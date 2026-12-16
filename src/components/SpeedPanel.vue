<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { TrendingUp, Square, Settings } from 'lucide-vue-next'
import BottomSheet from './BottomSheet.vue'
import TrainingSettings from './TrainingSettings.vue'
import { player, setRatePct as applyPct, SPEED_STEPS, training, startTraining, stopTraining } from '../stores/player'
import { track, trackSettled } from '../analytics'

const planOpen = ref(false)
function openPlan() {
  planOpen.value = true
  track('training-settings')
}

/** Cambiar la velocidad desde el panel (y contarlo una vez, con el valor final). */
function setRatePct(v: number, via: 'step' | 'plusminus' = 'plusminus') {
  applyPct(v)
  trackSettled('speed', 'speed-change', () => ({ pct: Math.round(player.rate * 100), via }))
}
import RepeatButton from './RepeatButton.vue'
import { m } from '../i18n'

const pct = computed(() => Math.round(player.rate * 100))
const editing = ref(false)
const draft = ref('')
const input = ref<HTMLInputElement>()

async function startEdit() {
  draft.value = String(pct.value)
  editing.value = true
  await nextTick()
  input.value?.select()
}
function commit() {
  const v = parseFloat(draft.value.replace(',', '.'))
  if (Number.isFinite(v)) setRatePct(v)
  editing.value = false
}

// ---------- Subir sola (modo entrenar) ----------
const canTrain = computed(() => player.status === 'ready' && player.b - player.a >= 0.05)
/** Si ya estás por debajo del objetivo, empieza desde tu velocidad; si no, desde el plan. */
function autoStart() {
  const from = pct.value < training.targetPct ? pct.value : Math.min(training.startPct, training.targetPct)
  startTraining(from)
}
const ladder = computed(() => {
  const start = Math.min(training.runStart, training.targetPct)
  const out: number[] = []
  for (let p = start; p < training.targetPct; p += training.stepPct) out.push(p)
  out.push(training.targetPct)
  return out
})
const status = computed(() => {
  const T = m.value.training
  if (training.finished) return T.done(pct.value)
  if (!player.playing) return T.paused
  const left = training.every - training.reps
  return pct.value >= training.targetPct
    ? T.atTarget(pct.value)
    : T.progress(training.reps + 1, training.every, pct.value, left, Math.min(pct.value + training.stepPct, training.targetPct))
})
</script>

<template>
  <section class="plate speed" aria-labelledby="speed-h">
    <div class="plate-head">
      <h2 id="speed-h" class="legend">{{ m.speed.title }}</h2>
      <button class="flat gear" :aria-label="m.speed.planSettings" :title="m.speed.planSettings" @click="openPlan"><Settings /></button>
    </div>

    <div class="value">
      <RepeatButton class="tnum nudge" :aria-label="m.speed.down(1)" :title="`−1 % (↓)`" @step="setRatePct(pct - 1)">−</RepeatButton>
      <input v-if="editing" ref="input" v-model="draft" class="field big" inputmode="numeric" :aria-label="m.speed.aria" @keydown.enter="commit" @keydown.esc="editing = false" @blur="commit" />
      <button v-else class="pct tnum" :title="m.speed.typeHint" :aria-label="`${m.speed.aria}: ${pct}`" @click="startEdit">{{ pct }}<span>%</span></button>
      <RepeatButton class="tnum nudge" :aria-label="m.speed.up(1)" :title="`+1 % (↑)`" @step="setRatePct(pct + 1)">+</RepeatButton>
    </div>

    <div class="keyrow steps" role="group" :aria-label="m.speed.quick">
      <button v-for="s in SPEED_STEPS" :key="s" class="key tnum" :class="{ down: pct === s }" :aria-pressed="pct === s" @click="setRatePct(s, 'step')">{{ s }}</button>
    </div>

    <!-- Subir sola -->
    <div v-if="training.active || training.finished" class="auto on" aria-live="polite">
      <div class="ladder" aria-hidden="true">
        <span v-for="p in ladder" :key="p" class="step" :class="{ done: pct > p || (training.finished && pct >= p), now: pct === p }" />
      </div>
      <div class="auto-row">
        <p class="status">{{ status }}</p>
        <button v-if="training.active" class="key small down" @click="stopTraining"><Square /> {{ m.training.stop }}</button>
        <button v-else class="key small" :disabled="!canTrain" @click="autoStart"><TrendingUp /> {{ m.speed.auto }}</button>
      </div>
    </div>
    <div v-else class="auto">
      <button class="key dark" :disabled="!canTrain" @click="autoStart"><TrendingUp /> {{ m.speed.auto }}</button>
      <button class="flat plan" :title="m.speed.planSettings" @click="openPlan">{{ m.speed.autoPlan(training.stepPct, training.every, training.targetPct) }}</button>
    </div>

    <BottomSheet :open="planOpen" :title="m.more.practice" @close="planOpen = false">
      <TrainingSettings />
    </BottomSheet>
  </section>
</template>

<style scoped>
.value {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 18px;
  margin: -6px 0 14px;
}
.value :deep(.nudge) {
  --h: 44px;
  min-width: 44px;
  font-size: 22px;
  font-weight: 400;
  border-radius: 50%;
  padding: 0;
}
.pct {
  border: none;
  background: none;
  font-size: 54px;
  font-weight: 300;
  font-variation-settings: 'wdth' 116;
  line-height: 1;
  letter-spacing: -0.02em;
  padding: 2px 10px;
  border-radius: 10px;
  min-width: 150px;
}
.pct:hover {
  background: color-mix(in srgb, var(--ink) 6%, transparent);
}
.pct span {
  font-size: 22px;
  color: var(--ink-3);
  margin-left: 4px;
  font-weight: 450;
}
.big {
  font-size: 28px;
  height: 56px;
  width: 120px;
  text-align: center;
}
.steps .key {
  --h: 48px;
  font-size: 16px;
  font-variation-settings: 'wdth' 108;
}
.auto {
  margin-top: 16px;
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.auto .plan {
  font-size: 13px;
  color: var(--ink-3);
}
.auto.on {
  flex-direction: column;
  align-items: stretch;
  gap: 10px;
}
.auto-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.status {
  margin: 0;
  font-size: 14px;
}
.ladder {
  display: flex;
  gap: 3px;
}
.step {
  flex: 1;
  height: 6px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--ink) 10%, transparent);
  transition: background var(--t-base) var(--ease);
}
.step.done {
  background: var(--ink-2);
}
.step.now {
  background: var(--led);
}
/* Cabecera: título a la izquierda; nota y engranaje a la derecha */
.speed .plate-head {
  justify-content: flex-start;
  align-items: center;
}

/* Engranaje: ajustes del entrenamiento */
.gear {
  margin: -6px -8px -6px auto;
  padding: 6px;
  color: var(--ink-2);
}
.gear svg {
  width: 20px;
  height: 20px;
}
.plan.flat {
  padding: 4px 6px;
  text-align: left;
  font: inherit;
  font-size: 13px;
  color: var(--ink-3);
  text-decoration: underline dotted;
  text-underline-offset: 3px;
}
</style>
