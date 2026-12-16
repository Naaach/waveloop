<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { SkipBack, Rewind, Play, Pause, FastForward, Repeat } from 'lucide-vue-next'
import { player, togglePlay, skip, goToA, toggleLoop, seek } from '../stores/player'
import { formatTime, parseTime } from '../waveform/format'
import TapeReel from './TapeReel.vue'
import { settings } from '../stores/settings'
import { m } from '../i18n'
import { ui } from '../stores/ui'
import { track } from '../analytics'

function openMarker(k: 'a' | 'b') {
  ui.marker = k
  track('marker-fine', { marker: k, from: 'counter' })
}

const editing = ref(false)
const draft = ref('')
const input = ref<HTMLInputElement>()

const progress = computed(() => (player.duration ? player.position / player.duration : 0))
const chars = computed(() => formatTime(player.position).split(''))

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
  <section class="deck" :aria-label="m.transport.label">
    <div class="counter-row">
      <TapeReel :fill="1 - progress" :spinning="player.playing" :rate="player.rate" />
      <div class="counter">
        <input
          v-if="editing"
          ref="input"
          v-model="draft"
          class="counter-input tnum"
          inputmode="decimal"
          :aria-label="m.transport.goTo"
          @keydown.enter="commit"
          @keydown.esc="editing = false"
          @blur="commit"
        />
        <button v-else class="digits" :title="m.transport.typeHint" :aria-label="m.transport.position(formatTime(player.position))" @click="startEdit">
          <span v-for="(c, i) in chars" :key="i" :class="/\d/.test(c) ? 'cell' : 'sep'">{{ c }}</span>
        </button>
        <div class="ab tnum">
          <button class="ab-btn" :title="m.marker.open('A')" @click="openMarker('a')"><b class="tag solid">A</b>{{ formatTime(player.a) }}</button>
          <button class="ab-btn" :title="m.marker.open('B')" @click="openMarker('b')"><b class="tag">B</b>{{ formatTime(player.b) }}</button>
        </div>
      </div>
      <TapeReel :fill="progress" :spinning="player.playing" :rate="player.rate" />
    </div>

    <div class="keys" role="group" :aria-label="m.transport.label">
      <button class="key" :title="m.transport.goToATitle" :aria-label="m.transport.goToA" @click="goToA"><SkipBack /></button>
      <button class="key" :title="m.transport.backTitle(settings.skipSeconds)" :aria-label="m.transport.back(settings.skipSeconds)" @click="skip(-settings.skipSeconds)"><Rewind /><span class="k">{{ settings.skipSeconds }} s</span></button>
      <button
        class="key dark play"
        :class="{ down: player.playing }"
        :disabled="player.status !== 'ready'"
        :aria-label="player.playing ? m.transport.pause : m.transport.play"
        :aria-pressed="player.playing"
        :title="m.transport.playTitle"
        @click="togglePlay"
      >
        <span class="led" :class="{ on: player.playing }" />
        <Pause v-if="player.playing" /><Play v-else />
      </button>
      <button class="key" :title="m.transport.fwdTitle(settings.skipSeconds)" :aria-label="m.transport.fwd(settings.skipSeconds)" @click="skip(settings.skipSeconds)"><span class="k">{{ settings.skipSeconds }} s</span><FastForward /></button>
      <button class="key" :class="{ down: player.loopEnabled }" :aria-pressed="player.loopEnabled" :title="m.transport.repeatTitle" :aria-label="m.transport.repeat" @click="toggleLoop">
        <Repeat /><span class="k">A–B</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.deck {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18px;
}
.counter-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 18px;
  width: 100%;
}
.counter {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
.digits {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 6px 8px;
  border: none;
  border-radius: 10px;
  background: var(--window);
  box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.55), 0 0 0 1px var(--shell-edge), 0 1px 0 1px var(--shell-light);
  color: var(--window-ink);
  font-size: 26px;
  font-weight: 500;
  font-variation-settings: 'wdth' 112;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}
.cell {
  display: inline-block;
  min-width: 0.78em;
  padding: 5px 0;
  text-align: center;
  border-radius: 3px;
  background: linear-gradient(var(--window-2), var(--window) 50%, var(--window-2));
}
.sep {
  color: var(--window-ink-2);
  padding: 0 1px;
}
.counter-input {
  width: 190px;
  height: 46px;
  border-radius: 10px;
  border: none;
  background: var(--window);
  color: var(--window-ink);
  text-align: center;
  font-size: 22px;
  font-variation-settings: 'wdth' 112;
}
.counter-input:focus {
  outline: 2px solid var(--ink);
}
.ab {
  display: flex;
  gap: 4px;
  font-size: 13px;
  color: var(--ink-2);
}
.ab-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: none;
  background: none;
  padding: 6px 8px;
  border-radius: 8px;
  color: inherit;
  font: inherit;
}
.ab-btn:hover {
  background: color-mix(in srgb, var(--ink) 7%, transparent);
}
.tag {
  display: inline-grid;
  place-items: center;
  width: 18px;
  height: 16px;
  border-radius: 4px;
  font-size: 11px;
  border: 1.5px solid var(--ink);
  color: var(--ink);
}
.tag.solid {
  background: var(--ink);
  color: var(--page);
}
.keys {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}
.keys .key {
  --h: 48px;
  min-width: 56px;
}
.k {
  font-size: 12px;
  font-weight: 600;
  font-variation-settings: 'wdth' 110;
}
.play {
  --h: 56px;
  min-width: 84px;
  margin-bottom: 3px;
}
.play .lucide {
  width: 22px;
  height: 22px;
  fill: currentColor;
}
.led {
  position: absolute;
  top: 7px;
  right: 8px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #4a4a4c;
  transition: background var(--t-base), box-shadow var(--t-base);
}
.led.on {
  background: var(--led);
  box-shadow: 0 0 6px var(--led-glow);
}
@media (max-width: 420px) {
  .counter-row {
    gap: 10px;
  }
  .counter-row :deep(.reel) {
    width: 48px;
    height: 48px;
  }
  .digits {
    font-size: 21px;
  }
  .keys {
    gap: 6px;
  }
  .keys .key {
    min-width: 0;
    padding: 0 10px;
  }
  .keys .key .k {
    display: none;
  }
  .play {
    min-width: 72px;
  }
}
</style>
