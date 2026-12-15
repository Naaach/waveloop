<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { BookmarkPlus, Pencil, ChevronUp, ChevronDown, Trash2, Download, Upload, Crosshair } from 'lucide-vue-next'
import { player, nudge, markerHere, setMarkerTime, saveCurrentLoop, selectLoop, renameLoop, removeLoop, moveLoop, exportLoops, importLoops } from '../stores/player'
import { formatTime } from '../waveform/format'
import TimeField from './TimeField.vue'
import RepeatButton from './RepeatButton.vue'

const steps = [-100, -10, -1, 1, 10, 100]
const fileInput = ref<HTMLInputElement>()
const naming = ref(false)
const newName = ref('')
const nameInput = ref<HTMLInputElement>()
const renaming = ref<string | null>(null)
const renameText = ref('')
const renameInput = ref<HTMLInputElement[]>()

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
async function startRename(id: string, name: string) {
  renaming.value = id
  renameText.value = name
  await nextTick()
  renameInput.value?.[0]?.select()
}
async function confirmRename() {
  if (renaming.value) await renameLoop(renaming.value, renameText.value)
  renaming.value = null
}
function confirmDelete(id: string, name: string) {
  if (confirm(`¿Eliminar el bucle «${name}»?`)) void removeLoop(id)
}
function onImport(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (f) void importLoops(f)
  ;(e.target as HTMLInputElement).value = ''
}
const label = (ms: number) => (ms > 0 ? `+${ms}` : `−${-ms}`)
</script>

<template>
  <section class="plate" aria-labelledby="loop-h">
    <div class="plate-head">
      <h2 id="loop-h" class="legend">Bucle A–B</h2>
      <span class="legend-note">Arrastra A y B en la onda. Con zoom, el ajuste es más fino.</span>
    </div>

    <div v-for="m in (['a', 'b'] as const)" :key="m" class="marker-row">
      <span class="tag" :class="{ solid: m === 'a' }">{{ m.toUpperCase() }}</span>
      <TimeField :value="m === 'a' ? player.a : player.b" :label="`Posición de ${m.toUpperCase()}`" @change="(t) => setMarkerTime(m, t)" />
      <div class="nudges" role="group" :aria-label="`Ajuste fino de ${m.toUpperCase()} en milisegundos`">
        <RepeatButton v-for="s in steps" :key="s" class="tnum" :title="`${label(s)} ms`" @step="nudge(m, s)">{{ label(s) }}</RepeatButton>
      </div>
      <button class="flat here" :title="`Poner ${m.toUpperCase()} en el cabezal (${m === 'a' ? 'I' : 'O'})`" @click="markerHere(m)"><Crosshair /> Aquí</button>
    </div>

    <div class="meta">
      <span class="tnum">Dura {{ (player.b - player.a).toFixed(3) }} s</span>
      <label class="check"><input v-model="player.snapZero" type="checkbox" /> Evitar clics en el salto</label>
    </div>

    <div class="saved">
      <div class="saved-head">
        <h3 class="sub">Guardados</h3>
        <button v-if="!naming" class="key small" @click="startSave"><BookmarkPlus /> Guardar este bucle</button>
      </div>

      <form v-if="naming" class="name-row" @submit.prevent="confirmSave">
        <input ref="nameInput" v-model="newName" class="field" aria-label="Nombre del bucle" maxlength="40" />
        <button class="key small dark" type="submit">Guardar</button>
        <button class="flat" type="button" @click="naming = false">Cancelar</button>
      </form>

      <p v-if="!player.loops.length && !naming" class="empty">Todavía no hay ninguno. Coloca A y B donde quieras y guárdalo con un nombre, por ejemplo «Solo» o «Puente».</p>

      <ol v-else class="list">
        <li v-for="l in player.loops" :key="l.id" class="item" :class="{ active: l.id === player.activeLoopId }">
          <form v-if="renaming === l.id" class="name-row" @submit.prevent="confirmRename">
            <input ref="renameInput" v-model="renameText" class="field" aria-label="Nuevo nombre" maxlength="40" />
            <button class="key small dark" type="submit">Hecho</button>
          </form>
          <template v-else>
            <button class="pick" :aria-pressed="l.id === player.activeLoopId" @click="selectLoop(l.id)">
              <span class="name">{{ l.name }}</span>
              <span class="range tnum">{{ formatTime(l.a, 2) }} – {{ formatTime(l.b, 2) }}</span>
            </button>
            <div v-if="l.id === player.activeLoopId" class="tools">
              <button class="flat" title="Renombrar" aria-label="Renombrar" @click="startRename(l.id, l.name)"><Pencil /></button>
              <button class="flat" title="Subir" aria-label="Subir" @click="moveLoop(l.id, -1)"><ChevronUp /></button>
              <button class="flat" title="Bajar" aria-label="Bajar" @click="moveLoop(l.id, 1)"><ChevronDown /></button>
              <button class="flat danger" title="Eliminar" aria-label="Eliminar" @click="confirmDelete(l.id, l.name)"><Trash2 /></button>
            </div>
          </template>
        </li>
      </ol>

      <div class="io">
        <button class="flat" @click="exportLoops"><Download /> Exportar bucles</button>
        <button class="flat" @click="fileInput?.click()"><Upload /> Importar bucles</button>
        <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="onImport" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.marker-row {
  display: grid;
  grid-template-columns: 26px 116px 1fr auto;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}
.tag {
  width: 26px;
  height: 24px;
  border-radius: 5px;
  display: grid;
  place-items: center;
  font-weight: 700;
  font-size: 13px;
  border: 1.5px solid var(--ink);
}
.tag.solid {
  background: var(--ink);
  color: var(--page);
}
.marker-row .field {
  width: 100%;
}
.nudges {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 4px;
}
.nudges :deep(.key) {
  padding: 0;
  font-size: 12.5px;
}
.here {
  padding: 0 8px;
}
@media (max-width: 640px) {
  .marker-row {
    grid-template-columns: 26px 1fr auto;
  }
  .nudges {
    grid-column: 1 / -1;
    order: 3;
  }
}
.meta {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  color: var(--ink-3);
  font-size: 13px;
  padding: 2px 0 16px;
  border-bottom: 1px solid var(--plate-line);
}
.saved {
  padding-top: 14px;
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
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  font-variation-settings: 'wdth' 112;
}
.empty {
  margin: 0;
  font-size: 14px;
  color: var(--ink-3);
  max-width: 52ch;
}
.name-row {
  display: flex;
  gap: 6px;
  align-items: center;
  width: 100%;
}
.name-row .field {
  flex: 1;
}
/* Lista como la etiqueta de una cinta: renglones finos */
.list {
  list-style: none;
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--plate-line);
}
.item {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 48px;
  border-bottom: 1px solid var(--plate-line);
  padding: 4px 2px;
}
.pick {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 10px;
  border: none;
  background: none;
  border-radius: 8px;
  text-align: left;
}
.pick:hover {
  background: color-mix(in srgb, var(--ink) 5%, transparent);
}
.name {
  font-weight: 560;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.range {
  font-size: 13px;
  color: var(--ink-3);
  flex: none;
}
.item.active .pick {
  background: var(--ink);
  color: var(--page);
}
.item.active .range {
  color: color-mix(in srgb, var(--page) 70%, transparent);
}
.tools {
  display: flex;
}
.tools .flat {
  padding: 0 8px;
}
.io {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
  margin-left: -10px;
}
</style>
