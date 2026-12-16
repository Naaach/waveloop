<script setup lang="ts">
import { computed } from 'vue'
import { player, setTuning, tuningCents, TUNING_PRESETS } from '../stores/player'
import RepeatButton from './RepeatButton.vue'
import { m } from '../i18n'

defineProps<{ flat?: boolean }>()

const cents = computed(() => tuningCents())
const changed = computed(() => Math.abs(cents.value) >= 0.05)
const centsLabel = computed(() => {
  const c = cents.value
  if (!changed.value) return m.value.tuning.original
  return m.value.tuning.cents(`${c > 0 ? '+' : '−'}${Math.abs(c).toFixed(1)}`)
})
function read(e: Event) {
  const v = parseFloat((e.target as HTMLInputElement).value.replace(',', '.'))
  return Number.isFinite(v) ? v : null
}
function setFrom(e: Event) {
  const v = read(e)
  if (v !== null) setTuning(v, player.tuningTo)
}
function setTo(e: Event) {
  const v = read(e)
  if (v !== null) setTuning(player.tuningFrom, v)
}
const to = (v: number) => setTuning(player.tuningFrom, v)
</script>

<template>
  <section :class="{ plate: !flat }" aria-labelledby="tune-h">
    <div class="plate-head">
      <h2 id="tune-h" class="legend" :class="{ small: flat }">{{ m.tuning.title }}</h2>
      <span class="legend-note">{{ m.tuning.note }}</span>
    </div>

    <div class="pair">
      <label class="hz">
        <span class="lbl">{{ m.tuning.recording }}</span>
        <span class="inp"><input class="field tnum" inputmode="decimal" :value="player.tuningFrom.toFixed(1)" @change="setFrom" /><span>Hz</span></span>
      </label>
      <label class="hz">
        <span class="lbl">{{ m.tuning.listenAt }}</span>
        <span class="inp"><input class="field tnum" inputmode="decimal" :value="player.tuningTo.toFixed(1)" @change="setTo" /><span>Hz</span></span>
      </label>
    </div>

    <div class="row">
      <div class="keyrow presets" role="group" :aria-label="m.tuning.presets">
        <button v-for="p in TUNING_PRESETS" :key="p" class="key tnum" :class="{ down: Math.abs(player.tuningTo - p) < 0.05 }" :aria-pressed="Math.abs(player.tuningTo - p) < 0.05" @click="to(p)">{{ p }}</button>
      </div>
      <div class="fine">
        <RepeatButton class="tnum" :aria-label="m.tuning.down('1')" @step="to(player.tuningTo - 1)">−1</RepeatButton>
        <RepeatButton class="tnum" :aria-label="m.tuning.down('0.1')" @step="to(player.tuningTo - 0.1)">−0,1</RepeatButton>
        <RepeatButton class="tnum" :aria-label="m.tuning.up('0.1')" @step="to(player.tuningTo + 0.1)">+0,1</RepeatButton>
        <RepeatButton class="tnum" :aria-label="m.tuning.up('1')" @step="to(player.tuningTo + 1)">+1</RepeatButton>
      </div>
    </div>

    <div class="foot">
      <span class="cents tnum" :class="{ changed }">{{ centsLabel }}</span>
      <button class="flat" :disabled="!changed" @click="to(player.tuningFrom)">{{ m.tuning.backToOriginal }}</button>
    </div>
  </section>
</template>

<style scoped>
.legend.small {
  font-size: 15px;
}
.pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-bottom: 14px;
}
.hz {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.lbl {
  font-size: 13px;
  color: var(--ink-2);
}
.inp {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--ink-3);
  font-size: 13px;
}
.inp .field {
  width: 100%;
  color: var(--ink);
  font-size: 18px;
  font-variation-settings: 'wdth' 108;
}
.row {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 12px;
  flex-wrap: wrap;
}
.presets {
  flex: 1 1 220px;
}
.fine {
  display: flex;
  gap: 4px;
}
.foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  flex-wrap: wrap;
}
.cents {
  font-size: 13px;
  color: var(--ink-3);
}
.cents.changed {
  color: var(--ink);
  font-weight: 600;
}
</style>
