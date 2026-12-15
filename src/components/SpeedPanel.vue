<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { player, setRatePct, SPEED_STEPS } from '../stores/player'
import RepeatButton from './RepeatButton.vue'

const pct = computed(() => Math.round(player.rate * 100))
const fill = computed(() => `${((pct.value - 25) / (150 - 25)) * 100}%`)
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
  <section class="card" aria-label="Velocidad">
    <h2 class="card-title">Velocidad <span class="hint">el tono no cambia</span></h2>

    <div class="value">
      <input v-if="editing" ref="input" v-model="draft" class="field big" inputmode="numeric" aria-label="Velocidad en %" @keydown.enter="commit" @keydown.esc="editing = false" @blur="commit" />
      <button v-else class="pct tnum" title="Toca para escribir" @click="startEdit">{{ pct }}<span>%</span></button>
    </div>

    <div class="chips steps" role="group" aria-label="Velocidades rápidas">
      <button v-for="s in SPEED_STEPS" :key="s" class="chip" :class="{ on: pct === s }" @click="setRatePct(s)">{{ s }}</button>
    </div>

    <div class="fine">
      <RepeatButton class="tnum" title="−5 % (Shift+[)" @step="setRatePct(pct - 5)">−5</RepeatButton>
      <RepeatButton class="tnum" title="−1 % ([)" @step="setRatePct(pct - 1)">−1</RepeatButton>
      <input
        type="range"
        min="25"
        max="150"
        step="1"
        :value="pct"
        :style="{ '--fill': fill }"
        aria-label="Velocidad"
        @input="setRatePct(+($event.target as HTMLInputElement).value)"
      />
      <RepeatButton class="tnum" title="+1 % (])" @step="setRatePct(pct + 1)">+1</RepeatButton>
      <RepeatButton class="tnum" title="+5 % (Shift+])" @step="setRatePct(pct + 5)">+5</RepeatButton>
    </div>
  </section>
</template>

<style scoped>
.value {
  display: flex;
  justify-content: center;
  margin-bottom: 12px;
}
.pct {
  border: none;
  background: none;
  font-size: 44px;
  font-weight: 300;
  line-height: 1;
  letter-spacing: -0.02em;
  padding: 2px 8px;
  border-radius: 8px;
}
.pct:hover {
  background: var(--surface-2);
}
.pct span {
  font-size: 22px;
  color: var(--text-2);
  margin-left: 2px;
}
.big {
  font-size: 28px;
  height: 48px;
  width: 110px;
  text-align: center;
}
.steps {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 6px;
  margin-bottom: 12px;
}
.steps .chip {
  padding: 0;
}
.fine {
  display: flex;
  align-items: center;
  gap: 6px;
}
.fine input {
  flex: 1;
}
.fine .btn {
  min-width: 40px;
}
</style>
