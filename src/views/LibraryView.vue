<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { listSongs, addSong, deleteSong, putSong, countLoopsBySong, type SongMeta } from '../data/db'
import { formatDuration } from '../waveform/format'
import { engine } from '../engine/AudioEngine'
import { toast } from '../stores/ui'
import Icon from '../components/Icon.vue'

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

async function importFiles(files: FileList | File[]) {
  const list = [...files].filter((f) => f.type.startsWith('audio/') || /\.(mp3|m4a|aac|wav|flac|ogg|opus|webm)$/i.test(f.name))
  if (!list.length) {
    toast('No es un archivo de audio.')
    return
  }
  engine.ensureContext()
  let last: SongMeta | null = null
  for (const f of list) {
    importing.value.push(f.name)
    try {
      last = await addSong(f)
    } catch (e) {
      toast(`No se ha podido guardar ${f.name}: ${(e as Error).message}`)
    } finally {
      importing.value = importing.value.filter((n) => n !== f.name)
    }
  }
  await refresh()
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {})
  if (list.length === 1 && last) router.push(`/song/${last.id}`)
}

function onPick(e: Event) {
  const files = (e.target as HTMLInputElement).files
  if (files) void importFiles(files)
  ;(e.target as HTMLInputElement).value = ''
}

function open(s: SongMeta) {
  engine.ensureContext()
  router.push(`/song/${s.id}`)
}

async function remove(s: SongMeta) {
  if (!confirm(`¿Eliminar "${s.title}" y sus bucles?`)) return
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
  if (e.dataTransfer?.files.length) void importFiles(e.dataTransfer.files)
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
    void importFiles(files)
  })
})
onBeforeUnmount(() => {
  window.removeEventListener('dragenter', onDragEnter)
  window.removeEventListener('dragleave', onDragLeave)
  window.removeEventListener('dragover', prevent)
  window.removeEventListener('drop', onDrop)
})

function ago(ts: number) {
  if (!ts) return 'sin abrir'
  const d = (Date.now() - ts) / 1000
  if (d < 60) return 'ahora'
  if (d < 3600) return `hace ${Math.floor(d / 60)} min`
  if (d < 86400) return `hace ${Math.floor(d / 3600)} h`
  return `hace ${Math.floor(d / 86400)} d`
}
</script>

<template>
  <div class="library">
    <header class="top">
      <div class="brand">
        <svg viewBox="0 0 32 32" class="logo" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="var(--accent)" />
          <path d="M6 16h2M10 11v10M14 7v18M18 12v8M22 9v14M26 16h0" stroke="var(--accent-contrast)" stroke-width="2.4" stroke-linecap="round" />
        </svg>
        <h1>WaveLoop</h1>
      </div>
      <button class="btn primary" @click="fileInput?.click()"><Icon name="plus" /> Importar</button>
      <input ref="fileInput" type="file" accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg" multiple hidden @change="onPick" />
    </header>

    <div v-if="songs.length > 4" class="search">
      <input v-model="query" class="field" type="search" placeholder="Buscar canción" aria-label="Buscar canción" />
    </div>

    <div v-if="importing.length" class="importing card">
      <span class="spinner" aria-hidden="true" /> Guardando {{ importing[0] }}…
    </div>

    <section v-if="!songs.length && !importing.length" class="empty">
      <div class="empty-icon"><Icon name="music" /></div>
      <h2>Añade una canción para empezar</h2>
      <p>Se guarda en este dispositivo y funciona sin conexión. También puedes arrastrar archivos aquí.</p>
      <button class="btn primary big" @click="fileInput?.click()"><Icon name="plus" /> Importar audio</button>
    </section>

    <ul v-else class="list card" role="list">
      <li v-for="s in filtered" :key="s.id" class="row">
        <template v-if="renaming === s.id">
          <form class="rename" @submit.prevent="confirmRename(s)">
            <input v-model="renameText" class="field" aria-label="Nuevo título" />
            <button class="btn primary small" type="submit">OK</button>
            <button class="btn small ghost" type="button" @click="renaming = null">Cancelar</button>
          </form>
        </template>
        <template v-else>
          <button class="open" @click="open(s)">
            <span class="name">{{ s.title }}</span>
            <span class="meta tnum">
              {{ s.duration ? formatDuration(s.duration) : '—' }} ·
              {{ loopCounts[s.id] ?? 0 }} bucle{{ (loopCounts[s.id] ?? 0) === 1 ? '' : 's' }} · {{ ago(s.lastOpenedAt) }}
            </span>
          </button>
          <button class="btn small ghost" title="Renombrar" aria-label="Renombrar" @click="startRename(s)"><Icon name="edit" /></button>
          <button class="btn small ghost danger" title="Eliminar" aria-label="Eliminar" @click="remove(s)"><Icon name="trash" /></button>
        </template>
      </li>
      <li v-if="!filtered.length" class="row none">Nada coincide con «{{ query }}».</li>
    </ul>

    <p class="foot">Atajos: Espacio reproducir · I / O marcar A / B · L bucle · [ ] velocidad · Z ver bucle</p>

    <div v-if="dragging" class="drop">Suelta para importar</div>
  </div>
</template>

<style scoped>
.library {
  max-width: 760px;
  margin: 0 auto;
  padding: max(12px, env(safe-area-inset-top)) 16px calc(32px + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 56px;
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
}
.logo {
  width: 30px;
  height: 30px;
}
h1 {
  margin: 0;
  font-size: 22px;
  font-weight: 680;
  letter-spacing: -0.01em;
}
.search .field {
  width: 100%;
}
.importing {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  color: var(--text-2);
}
.spinner {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2px solid var(--border-strong);
  border-top-color: var(--accent);
  animation: spin 0.8s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
.empty {
  text-align: center;
  padding: 56px 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
.empty-icon {
  width: 64px;
  height: 64px;
  border-radius: 18px;
  background: var(--accent-soft);
  color: var(--accent);
  display: grid;
  place-items: center;
  margin-bottom: 8px;
}
.empty-icon .icon {
  width: 30px;
  height: 30px;
}
.empty h2 {
  margin: 0;
  font-size: 19px;
}
.empty p {
  margin: 0 0 12px;
  color: var(--text-2);
  max-width: 360px;
}
.btn.big {
  min-height: 48px;
  padding: 0 22px;
  font-size: 16px;
}
.list {
  list-style: none;
  margin: 0;
  padding: 4px;
}
.row {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 2px 4px 2px 0;
  border-radius: 10px;
}
.row + .row {
  border-top: 1px solid var(--border);
}
.row.none {
  padding: 14px;
  color: var(--text-3);
  font-size: 14px;
}
.open {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 12px;
  border: none;
  background: none;
  border-radius: 10px;
  text-align: left;
}
.open:hover {
  background: var(--surface-2);
}
.name {
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.meta {
  font-size: 13px;
  color: var(--text-2);
}
.rename {
  display: flex;
  gap: 6px;
  flex: 1;
  padding: 8px;
}
.rename .field {
  flex: 1;
}
.foot {
  text-align: center;
  font-size: 12px;
  color: var(--text-3);
  margin: 8px 0 0;
}
@media (pointer: coarse) {
  .foot {
    display: none;
  }
}
.drop {
  position: fixed;
  inset: 12px;
  border: 2px dashed var(--accent);
  border-radius: 20px;
  background: color-mix(in srgb, var(--bg) 80%, transparent);
  backdrop-filter: blur(4px);
  display: grid;
  place-items: center;
  font-size: 20px;
  font-weight: 600;
  color: var(--accent);
  pointer-events: none;
  z-index: 50;
}
</style>
