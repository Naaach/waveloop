<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { listSongs, addSong, deleteSong, putSong, countLoopsBySong, type SongMeta } from '../data/db'
import { formatDuration } from '../waveform/format'
import { engine } from '../engine/AudioEngine'
import { toast } from '../stores/ui'
import { Plus, CassetteTape, Pencil, Trash2, Search, Settings, Play } from 'lucide-vue-next'
import SiteFooter from '../components/SiteFooter.vue'
import LangSwitch from '../components/LangSwitch.vue'
import { m } from '../i18n'
import { fileFormat, track } from '../analytics'

const router = useRouter()
const songs = ref<SongMeta[]>([])
const loopCounts = ref<Record<string, number>>({})
const query = ref('')
const fileInput = ref<HTMLInputElement>()
const importing = ref<string[]>([])
const dragging = ref(false)
const renaming = ref<string | null>(null)
const renameText = ref('')

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  return q ? songs.value.filter((s) => s.title.toLowerCase().includes(q)) : songs.value
})

async function refresh() {
  songs.value = await listSongs()
  loopCounts.value = await countLoopsBySong()
}

async function importFiles(files: FileList | File[], source: 'picker' | 'drop' | 'open-with' | 'demo') {
  const list = [...files].filter((f) => f.type.startsWith('audio/') || /\.(mp3|m4a|aac|wav|flac|ogg|opus|webm)$/i.test(f.name))
  if (!list.length) {
    toast(m.value.library.notAudio)
    return
  }
  engine.ensureContext()
  let last: SongMeta | null = null
  for (const f of list) {
    importing.value.push(f.name)
    try {
      last = await addSong(f)
      track('song-add', { source, format: fileFormat(f.name), mb: f.size < 5e6 ? '<5' : f.size < 15e6 ? '5-15' : f.size < 50e6 ? '15-50' : '50+' })
    } catch (e) {
      toast(m.value.library.saveFailed(f.name, (e as Error).message))
      track('song-error', { reason: 'save', format: fileFormat(f.name) })
    } finally {
      importing.value = importing.value.filter((n) => n !== f.name)
    }
  }
  await refresh()
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {})
  if (list.length === 1 && last) router.push(`/song/${last.id}`)
}

// Canción de ejemplo (compuesta para WaveLoop, sin derechos de terceros)
const loadingDemo = ref(false)
async function tryDemo() {
  loadingDemo.value = true
  engine.ensureContext()
  try {
    const blob = await (await fetch('/demo/ejemplo.m4a')).blob()
    await importFiles([new File([blob], m.value.library.demoName, { type: 'audio/mp4' })], 'demo')
  } finally {
    loadingDemo.value = false
  }
}

function onPick(e: Event) {
  const files = (e.target as HTMLInputElement).files
  if (files) void importFiles(files, 'picker')
  ;(e.target as HTMLInputElement).value = ''
}

function open(s: SongMeta) {
  engine.ensureContext()
  router.push(`/song/${s.id}`)
}

async function remove(s: SongMeta) {
  if (!confirm(m.value.library.deleteConfirm(s.title))) return
  await deleteSong(s.id)
  await refresh()
}

function startRename(s: SongMeta) {
  renaming.value = s.id
  renameText.value = s.title
}
async function confirmRename(s: SongMeta) {
  const t = renameText.value.trim()
  if (t) await putSong({ ...s, title: t })
  renaming.value = null
  await refresh()
}

// Arrastrar y soltar en toda la pantalla
let dragDepth = 0
function onDragEnter(e: DragEvent) {
  if (!e.dataTransfer?.types.includes('Files')) return
  dragDepth++
  dragging.value = true
}
function onDragLeave() {
  dragDepth = Math.max(0, dragDepth - 1)
  if (!dragDepth) dragging.value = false
}
function onDrop(e: DragEvent) {
  e.preventDefault()
  dragDepth = 0
  dragging.value = false
  if (e.dataTransfer?.files.length) void importFiles(e.dataTransfer.files, 'drop')
}
const prevent = (e: DragEvent) => e.preventDefault()

onMounted(() => {
  void refresh()
  window.addEventListener('dragenter', onDragEnter)
  window.addEventListener('dragleave', onDragLeave)
  window.addEventListener('dragover', prevent)
  window.addEventListener('drop', onDrop)
  // "Abrir con…" desde el sistema (PWA instalada en escritorio)
  const lq = (window as unknown as { launchQueue?: { setConsumer: (fn: (p: { files: FileSystemFileHandle[] }) => void) => void } }).launchQueue
  lq?.setConsumer(async (params) => {
    if (!params.files?.length) return
    const files = await Promise.all(params.files.map((h) => h.getFile()))
    void importFiles(files, 'open-with')
  })
})
onBeforeUnmount(() => {
  window.removeEventListener('dragenter', onDragEnter)
  window.removeEventListener('dragleave', onDragLeave)
  window.removeEventListener('dragover', prevent)
  window.removeEventListener('drop', onDrop)
})

const ago = (ts: number) => m.value.library.ago((Date.now() - ts) / 1000)
</script>

<template>
  <div class="library">
    <header class="top">
      <span class="brand">WaveLoop</span>
      <div class="actions">
        <LangSwitch />
        <RouterLink to="/ajustes" class="flat icon-link" :aria-label="m.footer.settings" :title="m.footer.settings"><Settings /></RouterLink>
        <button v-if="songs.length" class="key dark" @click="fileInput?.click()"><Plus /> <span class="add-label">{{ m.library.add }}</span></button>
      </div>
      <input ref="fileInput" type="file" accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg" multiple hidden @change="onPick" />
    </header>

    <label v-if="songs.length > 4" class="search">
      <Search />
      <input v-model="query" class="field" type="search" :placeholder="m.library.search" :aria-label="m.library.search" />
    </label>

    <div v-if="importing.length" class="importing"><span class="spinner" aria-hidden="true" /> {{ m.library.saving(importing[0]) }}</div>

    <section v-if="!songs.length && !importing.length" class="empty">
      <div class="cassette" aria-hidden="true">
        <span class="hole" /><span class="hole" />
      </div>
      <h1>{{ m.library.emptyTitle }}</h1>
      <p>{{ m.library.emptyText }}</p>
      <button class="key dark big" @click="fileInput?.click()"><Plus /> {{ m.library.add }}</button>
      <button class="flat demo" :disabled="loadingDemo" @click="tryDemo"><Play /> {{ m.library.demo }}</button>
    </section>

    <template v-else>
      <h1 class="legend list-title">{{ m.library.yourSongs }}</h1>
      <ul class="list" role="list">
        <li v-for="s in filtered" :key="s.id" class="row">
          <form v-if="renaming === s.id" class="rename" @submit.prevent="confirmRename(s)">
            <input v-model="renameText" class="field" :aria-label="m.library.newTitle" />
            <button class="key small dark" type="submit">{{ m.common.done }}</button>
            <button class="flat" type="button" @click="renaming = null">{{ m.common.cancel }}</button>
          </form>
          <template v-else>
            <button class="open" @click="open(s)">
              <CassetteTape class="tape-icon" />
              <span class="text">
                <span class="name">{{ s.title }}</span>
                <span class="meta tnum">
                  <span>{{ s.duration ? formatDuration(s.duration) : m.library.notOpened }}</span>
                  <span>{{ m.library.loops(loopCounts[s.id] ?? 0) }}</span>
                  <span v-if="s.lastOpenedAt">{{ ago(s.lastOpenedAt) }}</span>
                </span>
              </span>
            </button>
            <button class="flat" :title="m.common.rename" :aria-label="m.common.rename" @click="startRename(s)"><Pencil /></button>
            <button class="flat danger" :title="m.common.delete" :aria-label="m.common.delete" @click="remove(s)"><Trash2 /></button>
          </template>
        </li>
        <li v-if="!filtered.length" class="row none">{{ m.library.noMatch(query) }}</li>
      </ul>
    </template>

    <p class="foot">{{ m.library.shortcutsHint }}</p>
    <SiteFooter />

    <div v-if="dragging" class="drop">{{ m.library.drop }}</div>
  </div>
</template>

<style scoped>
.library {
  max-width: 720px;
  margin: 0 auto;
  padding: max(14px, env(safe-area-inset-top)) 16px calc(32px + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 60px;
}
.actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.icon-link {
  width: 40px;
  justify-content: center;
  padding: 0;
}
@media (max-width: 440px) {
  .add-label {
    display: none;
  }
}
.brand {
  font-size: 24px;
  font-weight: 800;
  font-style: italic;
  font-variation-settings: 'wdth' 125;
  letter-spacing: -0.015em;
}
.search {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--ink-3);
}
.search .field {
  flex: 1;
}
.importing {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  color: var(--ink-2);
}
.spinner {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2px solid var(--plate-line);
  border-top-color: var(--ink);
  animation: spin 0.8s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
.empty {
  text-align: center;
  padding: 48px 12px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
/* Casete dibujado con CSS: dos agujeros de bobina en una ventana grafito */
.cassette {
  width: 168px;
  height: 104px;
  border-radius: 12px;
  background: var(--shell);
  box-shadow: inset 0 1px 0 var(--shell-light), 0 0 0 1px var(--shell-edge);
  position: relative;
  margin-bottom: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 40px;
}
.cassette::before {
  content: '';
  position: absolute;
  inset: 26px 24px 30px;
  border-radius: 8px;
  background: var(--window);
}
.cassette::after {
  content: '';
  position: absolute;
  left: 44px;
  right: 44px;
  bottom: 0;
  height: 18px;
  border-radius: 6px 6px 0 0;
  border: 1px solid var(--shell-edge);
  border-bottom: none;
}
.hole {
  position: relative;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--window-ink);
  box-shadow: inset 0 0 0 8px var(--window-ink), inset 0 0 0 13px var(--window);
  margin-top: -4px;
}
.empty h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 650;
  font-variation-settings: 'wdth' 118;
}
.empty p {
  margin: 0 0 14px;
  color: var(--ink-2);
  max-width: 40ch;
}
.demo {
  margin-top: 4px;
}
.key.big {
  --h: 52px;
  padding: 0 24px;
  font-size: 16px;
}
.list-title {
  margin-top: 6px;
}
.list {
  list-style: none;
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--plate-line);
}
.row {
  display: flex;
  align-items: center;
  gap: 2px;
  border-bottom: 1px solid var(--plate-line);
  padding: 4px 0;
}
.row.none {
  padding: 16px 4px;
  color: var(--ink-3);
  font-size: 14px;
}
.open {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 10px;
  border: none;
  background: none;
  border-radius: 10px;
  text-align: left;
}
.open:hover {
  background: color-mix(in srgb, var(--ink) 5%, transparent);
}
.tape-icon {
  width: 26px;
  height: 26px;
  color: var(--ink-2);
  stroke-width: 1.5;
}
.text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.name {
  font-weight: 600;
  font-size: 16px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.meta {
  display: flex;
  gap: 12px;
  font-size: 13px;
  color: var(--ink-3);
}
.rename {
  display: flex;
  gap: 6px;
  flex: 1;
  padding: 8px 0;
  align-items: center;
}
.rename .field {
  flex: 1;
}
.foot {
  font-size: 13px;
  color: var(--ink-3);
  margin: 12px 0 0;
}
@media (pointer: coarse) {
  .foot {
    display: none;
  }
}
.drop {
  position: fixed;
  inset: 12px;
  border: 2px dashed var(--ink-2);
  border-radius: 24px;
  background: color-mix(in srgb, var(--page) 85%, transparent);
  backdrop-filter: blur(4px);
  display: grid;
  place-items: center;
  font-size: 22px;
  font-weight: 650;
  font-variation-settings: 'wdth' 118;
  pointer-events: none;
  z-index: 50;
}
</style>
