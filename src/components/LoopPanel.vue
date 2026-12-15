<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { Plus, Pencil, ChevronUp, ChevronDown, Trash2, Download, Upload, Crosshair, Save, Undo2 } from 'lucide-vue-next'
import { player, nudge, markerHere, setMarkerTime, newLoop, selectLoop, renameLoop, removeLoop, moveLoop, exportLoops, importLoops, activeModified, saveActiveLoop, revertActiveLoop } from '../stores/player'
import { formatTime } from '../waveform/format'
import TimeField from './TimeField.vue'
import RepeatButton from './RepeatButton.vue'
import { m } from '../i18n'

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
  if (confirm(m.value.loops.deleteConfirm(name))) void removeLoop(id)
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
      <h2 id="loop-h" class="legend">{{ m.loops.title }}</h2>
      <button v-if="!naming" class="key small" @click="startNew"><Plus /> {{ m.loops.new }}</button>
    </div>

    <form v-if="naming" class="name-row new" @submit.prevent="confirmNew">
      <input ref="nameInput" v-model="newName" class="field" :placeholder="m.loops.namePlaceholder" :aria-label="m.loops.nameAria" maxlength="40" />
      <button class="key small dark" type="submit">{{ m.loops.create }}</button>
      <button class="flat" type="button" @click="naming = false">{{ m.common.cancel }}</button>
    </form>
    <p v-if="naming" class="hint tnum">{{ m.loops.savedAt(formatTime(player.a, 2), formatTime(player.b, 2)) }}</p>

    <p v-if="!player.loops.length && !naming" class="empty">{{ m.loops.empty }}</p>
    <p v-else-if="player.loops.length && !naming" class="empty small">{{ m.loops.more }}</p>

    <ol v-if="player.loops.length" class="list">
      <li v-for="l in player.loops" :key="l.id" class="item" :class="{ active: l.id === player.activeLoopId }">
        <form v-if="renaming === l.id" class="name-row" @submit.prevent="confirmRename">
          <input ref="renameInput" v-model="renameText" class="field" :aria-label="m.loops.newName" maxlength="40" />
          <button class="key small dark" type="submit">{{ m.common.done }}</button>
        </form>
        <template v-else>
          <button class="pick" :aria-pressed="l.id === player.activeLoopId" @click="selectLoop(l.id)">
            <span class="dot" aria-hidden="true" />
            <span class="name">{{ l.name }}</span>
            <span class="range tnum">{{ formatTime(l.a, 2) }} – {{ formatTime(l.b, 2) }}</span>
          </button>
          <div v-if="l.id === player.activeLoopId" class="actions">
            <template v-if="modified">
              <span class="changed">{{ m.loops.unsaved(l.name) }}</span>
              <button class="key small dark" @click="saveActiveLoop"><Save /> {{ m.loops.saveChanges }}</button>
              <button class="flat" @click="revertActiveLoop"><Undo2 /> {{ m.loops.undo }}</button>
            </template>
            <template v-else>
              <button class="flat" @click="startRename(l.id, l.name)"><Pencil /> {{ m.common.rename }}</button>
              <button class="flat" :aria-label="m.common.moveUp" :title="m.common.moveUp" @click="moveLoop(l.id, -1)"><ChevronUp /></button>
              <button class="flat" :aria-label="m.common.moveDown" :title="m.common.moveDown" @click="moveLoop(l.id, 1)"><ChevronDown /></button>
              <button class="flat danger" @click="confirmDelete(l.id, l.name)"><Trash2 /> {{ m.common.delete }}</button>
            </template>
          </div>
        </template>
      </li>
    </ol>

    <div class="editor">
      <h3 class="sub">
        <template v-if="active">{{ m.loops.editOf(active.name, modified) }}</template>
        <template v-else>{{ m.loops.editNone }}</template>
        <span class="legend-note tnum">{{ m.loops.lasts((player.b - player.a).toFixed(3)) }}</span>
      </h3>

      <div v-for="mk in (['a', 'b'] as const)" :key="mk" class="marker-row">
        <span class="tag" :class="{ solid: mk === 'a' }">{{ mk.toUpperCase() }}</span>
        <TimeField :value="mk === 'a' ? player.a : player.b" :label="m.loops.positionOf(mk.toUpperCase())" @change="(t) => setMarkerTime(mk, t)" />
        <div class="nudges" role="group" :aria-label="m.loops.moveMs(mk.toUpperCase())">
          <RepeatButton v-for="s in steps" :key="s" class="tnum" :title="`${label(s)} ms`" @step="nudge(mk, s)">{{ label(s) }}</RepeatButton>
        </div>
        <button class="flat here" :title="m.loops.hereTitle(mk.toUpperCase(), mk === 'a' ? 'I' : 'O')" @click="markerHere(mk)"><Crosshair /> {{ m.common.here }}</button>
      </div>

      <label class="check"><input v-model="player.snapZero" type="checkbox" /> {{ m.loops.snap }}</label>
    </div>

    <div class="io">
      <button class="flat" @click="exportLoops"><Download /> {{ m.loops.export }}</button>
      <button class="flat" @click="fileInput?.click()"><Upload /> {{ m.loops.import }}</button>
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
