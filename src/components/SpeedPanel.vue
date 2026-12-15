<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { player, setRatePct, SPEED_STEPS } from '../stores/player'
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
</script>

<template>
  <section class="plate speed" aria-labelledby="speed-h">
    <div class="plate-head">
      <h2 id="speed-h" class="legend">{{ m.speed.title }}</h2>
      <span class="legend-note">{{ m.speed.note }}</span>
    </div>

    <div class="value">
      <input v-if="editing" ref="input" v-model="draft" class="field big" inputmode="numeric" :aria-label="m.speed.aria" @keydown.enter="commit" @keydown.esc="editing = false" @blur="commit" />
      <button v-else class="pct tnum" :title="m.speed.typeHint" @click="startEdit">{{ pct }}<span>%</span></button>
    </div>

    <div class="keyrow" role="group" :aria-label="m.speed.quick">
      <button v-for="s in SPEED_STEPS" :key="s" class="key tnum" :class="{ down: pct === s }" :aria-pressed="pct === s" @click="setRatePct(s)">{{ s }}</button>
    </div>

    <div class="fine">
      <RepeatButton class="tnum" :title="`−5 % (Shift+↓)`" :aria-label="m.speed.down(5)" @step="setRatePct(pct - 5)">−5</RepeatButton>
      <RepeatButton class="tnum" :title="`−1 % (↓)`" :aria-label="m.speed.down(1)" @step="setRatePct(pct - 1)">−1</RepeatButton>
      <input type="range" min="25" max="150" step="1" :value="pct" :aria-label="m.speed.slider" @input="setRatePct(+($event.target as HTMLInputElement).value)" />
      <RepeatButton class="tnum" :title="`+1 % (↑)`" :aria-label="m.speed.up(1)" @step="setRatePct(pct + 1)">+1</RepeatButton>
      <RepeatButton class="tnum" :title="`+5 % (Shift+↑)`" :aria-label="m.speed.up(5)" @step="setRatePct(pct + 5)">+5</RepeatButton>
    </div>
  </section>
</template>

<style scoped>
.value {
  display: flex;
  justify-content: center;
  margin: -4px 0 14px;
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
.keyrow {
  margin-bottom: 14px;
}
.keyrow .key {
  --h: 44px;
  font-size: 15px;
  font-variation-settings: 'wdth' 108;
}
.fine {
  display: flex;
  align-items: center;
  gap: 6px;
}
.fine input {
  flex: 1;
  margin: 0 4px;
}
.fine :deep(.key) {
  min-width: 40px;
}
</style>
