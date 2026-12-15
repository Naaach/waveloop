<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { player, togglePlay, skip, goToA, toggleLoop, seek } from '../stores/player'
import { formatTime, parseTime } from '../waveform/format'
import Icon from './Icon.vue'

const editing = ref(false)
const draft = ref('')
const input = ref<HTMLInputElement>()

async function startEdit() {
  draft.value = formatTime(player.position)
  editing.value = true
  await nextTick()
  input.value?.select()
}
function commit() {
  const t = parseTime(draft.value)
  if (t !== null) seek(t)
  editing.value = false
}
</script>

<template>
  <section class="card transport" aria-label="Transporte">
    <div class="time">
      <input
        v-if="editing"
        ref="input"
        v-model="draft"
        class="field big-input"
        inputmode="decimal"
        aria-label="Ir a la posición"
        @keydown.enter="commit"
        @keydown.esc="editing = false"
        @blur="commit"
      />
      <button v-else class="now tnum" title="Toca para escribir una posición" @click="startEdit">{{ formatTime(player.position) }}</button>
      <div class="ab tnum">
        <span class="a">A {{ formatTime(player.a) }}</span>
        <span class="dot">·</span>
        <span class="b">B {{ formatTime(player.b) }}</span>
        <span class="dot">·</span>
        <span>{{ (player.b - player.a).toFixed(3) }} s</span>
      </div>
    </div>
    <div class="controls">
      <button class="btn ghost" title="Ir a A (Enter)" aria-label="Ir a A" @click="goToA"><Icon name="toA" /></button>
      <button class="btn ghost tnum" title="Atrás 5 s (←)" @click="skip(-5)">−5s</button>
      <button class="play" :class="{ playing: player.playing }" :disabled="player.status !== 'ready'" :aria-label="player.playing ? 'Pausa' : 'Reproducir'" title="Reproducir / pausa (Espacio)" @click="togglePlay">
        <Icon :name="player.playing ? 'pause' : 'play'" />
      </button>
      <button class="btn ghost tnum" title="Adelante 5 s (→)" @click="skip(5)">+5s</button>
      <button class="btn" :class="{ on: player.loopEnabled }" :aria-pressed="player.loopEnabled" title="Repetir A–B (L)" aria-label="Repetir A–B" @click="toggleLoop">
        <Icon name="loop" />
      </button>
    </div>
  </section>
</template>

<style scoped>
.transport {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: 18px 16px;
}
.time {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.now {
  border: none;
  background: none;
  font-size: 40px;
  font-weight: 300;
  letter-spacing: -0.02em;
  line-height: 1.1;
  padding: 0 6px;
  border-radius: 8px;
}
.now:hover {
  background: var(--surface-2);
}
.big-input {
  font-size: 28px;
  height: 48px;
  width: 210px;
  text-align: center;
}
.ab {
  font-size: 13px;
  color: var(--text-2);
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  justify-content: center;
}
.ab .a {
  color: var(--accent);
  font-weight: 600;
}
.ab .b {
  color: var(--accent-b);
  font-weight: 600;
}
.dot {
  color: var(--text-3);
}
.controls {
  display: flex;
  align-items: center;
  gap: 10px;
}
.play {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  border: none;
  background: var(--accent);
  color: var(--accent-contrast);
  display: grid;
  place-items: center;
  transition: transform var(--t-fast) var(--ease), background var(--t-fast) var(--ease);
  touch-action: manipulation;
}
.play:hover {
  background: var(--accent-strong);
}
.play:active {
  transform: scale(0.94);
}
.play:disabled {
  opacity: 0.4;
}
.play .icon {
  width: 28px;
  height: 28px;
}
.play:not(.playing) .icon {
  transform: translateX(2px);
}
</style>
