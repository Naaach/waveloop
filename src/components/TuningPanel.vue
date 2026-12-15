<script setup lang="ts">
import { computed } from 'vue'
import { player, setTuning, tuningCents, TUNING_PRESETS } from '../stores/player'
import RepeatButton from './RepeatButton.vue'

const cents = computed(() => tuningCents())
const centsLabel = computed(() => {
  const c = cents.value
  if (Math.abs(c) < 0.05) return 'Original'
  return `${c > 0 ? '+' : '−'}${Math.abs(c).toFixed(1)} cents`
})
function setFrom(e: Event) {
  const v = parseFloat((e.target as HTMLInputElement).value.replace(',', '.'))
  if (Number.isFinite(v)) setTuning(v, player.tuningTo)
}
function setTo(e: Event) {
  const v = parseFloat((e.target as HTMLInputElement).value.replace(',', '.'))
  if (Number.isFinite(v)) setTuning(player.tuningFrom, v)
}
const to = (v: number) => setTuning(player.tuningFrom, v)
</script>

<template>
  <section class="card" aria-label="Afinación">
    <h2 class="card-title">Afinación <span class="hint">opcional · no cambia el tempo</span></h2>

    <div class="pair">
      <label class="hz">
        <span class="lbl">La de la canción</span>
        <span class="inp"><input class="field tnum" inputmode="decimal" :value="player.tuningFrom.toFixed(1)" @change="setFrom" /> Hz</span>
      </label>
      <span class="arrow" aria-hidden="true">→</span>
      <label class="hz">
        <span class="lbl">Oír en</span>
        <span class="inp"><input class="field tnum" inputmode="decimal" :value="player.tuningTo.toFixed(1)" @change="setTo" /> Hz</span>
      </label>
    </div>

    <div class="row">
      <div class="chips" role="group" aria-label="Afinaciones habituales">
        <button v-for="p in TUNING_PRESETS" :key="p" class="chip" :class="{ on: Math.abs(player.tuningTo - p) < 0.05 }" @click="to(p)">{{ p }}</button>
      </div>
      <div class="fine">
        <RepeatButton class="tnum" title="−1 Hz" @step="to(player.tuningTo - 1)">−1</RepeatButton>
        <RepeatButton class="tnum" title="−0.1 Hz" @step="to(player.tuningTo - 0.1)">−.1</RepeatButton>
        <RepeatButton class="tnum" title="+0.1 Hz" @step="to(player.tuningTo + 0.1)">+.1</RepeatButton>
        <RepeatButton class="tnum" title="+1 Hz" @step="to(player.tuningTo + 1)">+1</RepeatButton>
      </div>
    </div>

    <div class="foot">
      <span class="cents tnum" :class="{ changed: Math.abs(cents) >= 0.05 }">{{ centsLabel }}</span>
      <button class="btn small ghost" :disabled="Math.abs(cents) < 0.05" @click="to(player.tuningFrom)">Volver al original</button>
    </div>
  </section>
</template>

<style scoped>
.pair {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  margin-bottom: 12px;
}
.hz {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1;
  min-width: 0;
}
.lbl {
  font-size: 12px;
  color: var(--text-2);
}
.inp {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--text-2);
  font-size: 13px;
}
.inp .field {
  width: 100%;
  font-size: 17px;
}
.arrow {
  color: var(--text-3);
  padding-bottom: 9px;
}
.row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.fine {
  display: flex;
  gap: 4px;
}
.fine .btn {
  min-width: 40px;
}
.foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 10px;
}
.cents {
  font-size: 13px;
  color: var(--text-3);
}
.cents.changed {
  color: var(--accent);
  font-weight: 600;
}
</style>
