<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { Plus, Pencil, ChevronUp, ChevronDown, Trash2, Download, Upload, Crosshair, Save, Undo2 } from 'lucide-vue-next'
import { player, nudge, markerHere, setMarkerTime, newLoop, selectLoop, renameLoop, removeLoop, moveLoop, exportLoops, importLoops, activeModified, saveActiveLoop, revertActiveLoop } from '../stores/player'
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

const active = computed(() => player.loops.find((l) => l.id === player.activeLoopId) ?? null)
// Depende de A/B y del bucle activo: se recalcula al mover los selectores
const modified = computed(() => (void player.a, void player.b, void player.loops.length, activeModified()))

async function startNew() {
  newName.value = ''
  naming.value = true
  await nextTick()
  nameInput.value?.focus()
}
async function confirmNew() {
  await newLoop(newName.value)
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
      <h2 id="loop-h" class="legend">Bucles</h2>
      <button v-if="!naming" class="key small" @click="startNew"><Plus /> Nuevo bucle</button>
    </div>

    <form v-if="naming" class="name-row new" @submit.prevent="confirmNew">
      <input ref="nameInput" v-model="newName" class="field" :placeholder="`Nombre, p. ej. «Solo» o «Puente»`" aria-label="Nombre del bucle nuevo" maxlength="40" />
      <button class="key small dark" type="submit">Crear</button>
      <button class="flat" type="button" @click="naming = false">Cancelar</button>
    </form>
    <p v-if="naming" class="hint tnum">Se guarda con A y B donde están ahora ({{ formatTime(player.a, 2) }} – {{ formatTime(player.b, 2) }}).</p>

    <p v-if="!player.loops.length && !naming" class="empty">Coloca A y B en la onda y pulsa «Nuevo bucle» para guardarlo con un nombre. Puedes tener tantos como quieras; suena uno cada vez.</p>
    <p v-else-if="player.loops.length && !naming" class="empty small">Para otro bucle: coloca A y B en otra parte y pulsa «Nuevo bucle». Tocar uno de la lista lo carga.</p>

    <ol v-if="player.loops.length" class="list">
      <li v-for="l in player.loops" :key="l.id" class="item" :class="{ active: l.id === player.activeLoopId }">
        <form v-if="renaming === l.id" class="name-row" @submit.prevent="confirmRename">
          <input ref="renameInput" v-model="renameText" class="field" aria-label="Nuevo nombre" maxlength="40" />
          <button class="key small dark" type="submit">Hecho</button>
        </form>
        <template v-else>
          <button class="pick" :aria-pressed="l.id === player.activeLoopId" @click="selectLoop(l.id)">
            <span class="dot" aria-hidden="true" />
            <span class="name">{{ l.name }}</span>
            <span class="range tnum">{{ formatTime(l.a, 2) }} – {{ formatTime(l.b, 2) }}</span>
          </button>
          <div v-if="l.id === player.activeLoopId" class="actions">
            <template v-if="modified">
              <span class="changed">Has movido A o B: aún no está guardado en «{{ l.name }}»</span>
              <button class="key small dark" @click="saveActiveLoop"><Save /> Guardar cambios</button>
              <button class="flat" @click="revertActiveLoop"><Undo2 /> Deshacer</button>
            </template>
            <template v-else>
              <button class="flat" @click="startRename(l.id, l.name)"><Pencil /> Renombrar</button>
              <button class="flat" aria-label="Subir en la lista" title="Subir" @click="moveLoop(l.id, -1)"><ChevronUp /></button>
              <button class="flat" aria-label="Bajar en la lista" title="Bajar" @click="moveLoop(l.id, 1)"><ChevronDown /></button>
              <button class="flat danger" @click="confirmDelete(l.id, l.name)"><Trash2 /> Eliminar</button>
            </template>
          </div>
        </template>
      </li>
    </ol>

    <div class="editor">
      <h3 class="sub">
        <template v-if="active">A y B de «{{ active.name }}»{{ modified ? ' (sin guardar)' : '' }}</template>
        <template v-else>Ajustar A y B</template>
        <span class="legend-note tnum">dura {{ (player.b - player.a).toFixed(3) }} s</span>
      </h3>

      <div v-for="m in (['a', 'b'] as const)" :key="m" class="marker-row">
        <span class="tag" :class="{ solid: m === 'a' }">{{ m.toUpperCase() }}</span>
        <TimeField :value="m === 'a' ? player.a : player.b" :label="`Posición de ${m.toUpperCase()}`" @change="(t) => setMarkerTime(m, t)" />
        <div class="nudges" role="group" :aria-label="`Mover ${m.toUpperCase()} en milisegundos`">
          <RepeatButton v-for="s in steps" :key="s" class="tnum" :title="`${label(s)} ms`" @step="nudge(m, s)">{{ label(s) }}</RepeatButton>
        </div>
        <button class="flat here" :title="`Poner ${m.toUpperCase()} en el cabezal (${m === 'a' ? 'I' : 'O'})`" @click="markerHere(m)"><Crosshair /> Aquí</button>
      </div>

      <label class="check"><input v-model="player.snapZero" type="checkbox" /> Evitar clics en el salto de B a A</label>
    </div>

    <div class="io">
      <button class="flat" @click="exportLoops"><Download /> Exportar bucles</button>
      <button class="flat" @click="fileInput?.click()"><Upload /> Importar bucles</button>
      <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="onImport" />
    </div>
  </section>
</template>

<style scoped>
.hint,
.empty {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--ink-3);
  max-width: 56ch;
}
.empty {
  font-size: 14px;
}
.name-row {
  display: flex;
  gap: 6px;
  align-items: center;
  width: 100%;
}
.name-row.new {
  margin-bottom: 6px;
}
.name-row .field {
  flex: 1;
}
/* Lista como la etiqueta de una cinta: renglones finos */
.list {
  list-style: none;
  margin: 0 0 18px;
  padding: 0;
  border-top: 1px solid var(--plate-line);
}
.item {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 4px;
  border-bottom: 1px solid var(--plate-line);
  padding: 4px 0;
}
.pick {
  width: 100%;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 42px;
  padding: 0 12px;
  border: none;
  background: none;
  border-radius: 8px;
  text-align: left;
}
.pick:hover {
  background: color-mix(in srgb, var(--ink) 5%, transparent);
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 1.5px solid var(--ink-3);
  flex: none;
}
.name {
  font-weight: 560;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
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
.item.active .dot {
  border-color: var(--led);
  background: var(--led);
}
.item.active .range {
  color: color-mix(in srgb, var(--page) 70%, transparent);
}
.actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 6px;
  padding: 2px 4px 6px;
}
.actions .flat {
  padding: 0 8px;
}
.changed {
  flex-basis: 100%;
  padding: 2px 4px 4px;
  font-size: 13px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.changed::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--led);
}
.empty.small {
  font-size: 13px;
}
.editor {
  border-top: 1px solid var(--plate-line);
  padding-top: 14px;
}
.list + .editor {
  border-top: none;
  padding-top: 0;
}
.sub {
  margin: 0 0 12px;
  font-size: 14px;
  font-weight: 600;
  font-variation-settings: 'wdth' 112;
  display: flex;
  gap: 10px;
  align-items: baseline;
  flex-wrap: wrap;
}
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
.check {
  margin-top: 4px;
  font-size: 13px;
}
.io {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
  margin: 14px 0 0 -10px;
  padding-top: 10px;
  border-top: 1px solid var(--plate-line);
}
</style>
