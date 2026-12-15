<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import {
  player, nudge, markerHere, setMarkerTime, saveCurrentLoop, selectLoop, renameLoop, recolorLoop, removeLoop, moveLoop,
  exportLoops, importLoops, LOOP_COLORS,
} from '../stores/player'
import { formatTime } from '../waveform/format'
import TimeField from './TimeField.vue'
import RepeatButton from './RepeatButton.vue'
import Icon from './Icon.vue'

const steps = [-100, -10, -1, 1, 10, 100]
const fileInput = ref<HTMLInputElement>()
const naming = ref(false)
const newName = ref('')
const nameInput = ref<HTMLInputElement>()
const renaming = ref<string | null>(null)
const renameText = ref('')

const active = computed(() => player.loops.find((l) => l.id === player.activeLoopId) ?? null)

async function startSave() {
  newName.value = `Bucle ${player.loops.length + 1}`
  naming.value = true
  await nextTick()
  nameInput.value?.select()
}
async function confirmSave() {
  await saveCurrentLoop(newName.value)
  naming.value = false
}
function startRename(id: string, name: string) {
  renaming.value = id
  renameText.value = name
}
async function confirmRename() {
  if (renaming.value) await renameLoop(renaming.value, renameText.value)
  renaming.value = null
}
function confirmDelete(id: string, name: string) {
  if (confirm(`¿Eliminar el bucle "${name}"?`)) void removeLoop(id)
}
function onImport(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (f) void importLoops(f)
  ;(e.target as HTMLInputElement).value = ''
}
const label = (ms: number) => (ms > 0 ? `+${ms}` : `−${-ms}`)
</script>

<template>
  <section class="card" aria-label="Bucle">
    <h2 class="card-title">Bucle <span class="hint">arrastra A y B en la onda · con zoom, el ajuste es más fino</span></h2>

    <div v-for="m in (['a', 'b'] as const)" :key="m" class="marker-row" :class="m">
      <span class="tag">{{ m.toUpperCase() }}</span>
      <TimeField :value="m === 'a' ? player.a : player.b" :label="`Posición de ${m.toUpperCase()}`" @change="(t) => setMarkerTime(m, t)" />
      <div class="nudges">
        <RepeatButton v-for="s in steps" :key="s" class="tnum" :title="`${label(s)} ms`" @step="nudge(m, s)">{{ label(s) }}</RepeatButton>
      </div>
      <button class="btn small" @click="markerHere(m)">{{ m.toUpperCase() }} aquí</button>
    </div>

    <div class="meta">
      <span class="tnum">Duración {{ (player.b - player.a).toFixed(3) }} s</span>
      <label class="check"><input v-model="player.snapZero" type="checkbox" /> Ajustar a cruce por cero</label>
    </div>

    <div class="saved">
      <div class="saved-head">
        <span class="sub">Guardados</span>
        <button v-if="!naming" class="btn small" @click="startSave"><Icon name="save" /> Guardar bucle</button>
      </div>
      <form v-if="naming" class="name-row" @submit.prevent="confirmSave">
        <input ref="nameInput" v-model="newName" class="field" aria-label="Nombre del bucle" maxlength="40" />
        <button class="btn primary small" type="submit">Guardar</button>
        <button class="btn small ghost" type="button" @click="naming = false">Cancelar</button>
      </form>

      <p v-if="!player.loops.length && !naming" class="empty">Aún no hay bucles guardados. Coloca A y B y pulsa «Guardar bucle».</p>

      <div v-else class="chips loops">
        <button
          v-for="l in player.loops"
          :key="l.id"
          class="chip loop-chip"
          :class="{ on: l.id === player.activeLoopId }"
          :style="{ '--c': LOOP_COLORS[l.color] }"
          :title="`${formatTime(l.a)} – ${formatTime(l.b)}`"
          @click="selectLoop(l.id)"
        >
          <span class="dot" />{{ l.name }}
        </button>
      </div>

      <div v-if="active" class="active-tools">
        <template v-if="renaming === active.id">
          <form class="name-row" @submit.prevent="confirmRename">
            <input v-model="renameText" class="field" aria-label="Nuevo nombre" maxlength="40" />
            <button class="btn primary small" type="submit">OK</button>
          </form>
        </template>
        <template v-else>
          <span class="sub tnum">«{{ active.name }}» · {{ formatTime(active.a) }} – {{ formatTime(active.b) }}</span>
          <div class="row-btns">
            <button class="btn small ghost" title="Renombrar" aria-label="Renombrar" @click="startRename(active.id, active.name)"><Icon name="edit" /></button>
            <button class="btn small ghost" title="Cambiar color" aria-label="Cambiar color" @click="recolorLoop(active.id)">
              <span class="swatch" :style="{ background: LOOP_COLORS[active.color] }" />
            </button>
            <button class="btn small ghost" title="Mover a la izquierda" aria-label="Mover antes" @click="moveLoop(active.id, -1)"><Icon name="up" style="transform: rotate(-90deg)" /></button>
            <button class="btn small ghost" title="Mover a la derecha" aria-label="Mover después" @click="moveLoop(active.id, 1)"><Icon name="up" style="transform: rotate(90deg)" /></button>
            <button class="btn small ghost danger" title="Eliminar" aria-label="Eliminar" @click="confirmDelete(active.id, active.name)"><Icon name="trash" /></button>
          </div>
        </template>
      </div>

      <div class="io">
        <button class="btn small" @click="exportLoops"><Icon name="download" /> Exportar bucles</button>
        <button class="btn small" @click="fileInput?.click()"><Icon name="upload" /> Importar bucles</button>
        <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="onImport" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.marker-row {
  display: grid;
  grid-template-columns: 28px 118px 1fr auto;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.tag {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  display: grid;
  place-items: center;
  font-weight: 700;
  font-size: 13px;
  color: var(--accent-contrast);
}
.a .tag {
  background: var(--accent);
}
.b .tag {
  background: var(--accent-b);
}
.marker-row .field {
  width: 100%;
}
.nudges {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
.nudges .btn {
  padding: 0 6px;
  min-width: 40px;
}
@media (max-width: 640px) {
  .marker-row {
    grid-template-columns: 28px 1fr auto;
  }
  .nudges {
    grid-column: 1 / -1;
    order: 3;
    display: grid;
    grid-template-columns: repeat(6, 1fr);
  }
}
.meta {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  color: var(--text-2);
  font-size: 13px;
  padding: 4px 0 14px;
  border-bottom: 1px solid var(--border);
}
.check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}
.check input {
  accent-color: var(--accent);
  width: 16px;
  height: 16px;
}
.saved {
  padding-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.saved-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.sub {
  font-size: 13px;
  color: var(--text-2);
}
.empty {
  margin: 0;
  font-size: 13px;
  color: var(--text-3);
}
.name-row {
  display: flex;
  gap: 6px;
}
.name-row .field {
  flex: 1;
}
.loop-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.loop-chip .dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--c);
}
.loop-chip.on {
  background: color-mix(in srgb, var(--c) 16%, var(--surface));
  border-color: var(--c);
  color: var(--text);
}
.active-tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 6px 8px 6px 12px;
  border-radius: 10px;
  background: var(--surface-2);
}
.row-btns {
  display: flex;
  gap: 2px;
}
.swatch {
  width: 14px;
  height: 14px;
  border-radius: 50%;
}
.io {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  padding-top: 4px;
}
</style>
