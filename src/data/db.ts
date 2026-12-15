import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { t } from '../i18n'

export interface SongMeta {
  id: string
  title: string
  fileName: string
  mimeType: string
  size: number
  duration: number // 0 hasta la primera vez que se abre
  addedAt: number
  lastOpenedAt: number
  overview?: Int8Array
}

export interface Loop {
  id: string
  songId: string
  name: string
  a: number
  b: number
  color: number // índice en la paleta fija
  order: number
  createdAt: number
}

export interface SongState {
  songId: string
  rate: number
  tuningFromHz: number
  tuningToHz: number
  volume: number
  lastPosition: number
  activeLoopId: string | null
  loopEnabled: boolean
  draftLoop: { a: number; b: number } | null
  viewport: { start: number; pps: number } | null
  follow: boolean
  snapZero: boolean
  training?: { startPct: number; stepPct: number; every: number; targetPct: number }
}

interface WaveLoopDB extends DBSchema {
  songs: { key: string; value: SongMeta }
  files: { key: string; value: { songId: string; blob: Blob } }
  loops: { key: string; value: Loop; indexes: { bySong: string } }
  songState: { key: string; value: SongState }
  settings: { key: string; value: { key: string; value: unknown } }
}

let dbp: Promise<IDBPDatabase<WaveLoopDB>> | null = null

export function db() {
  if (!dbp)
    dbp = openDB<WaveLoopDB>('waveloop', 1, {
      upgrade(d, oldVersion) {
        if (oldVersion < 1) {
          d.createObjectStore('songs', { keyPath: 'id' })
          d.createObjectStore('files', { keyPath: 'songId' })
          d.createObjectStore('loops', { keyPath: 'id' }).createIndex('bySong', 'songId')
          d.createObjectStore('songState', { keyPath: 'songId' })
          d.createObjectStore('settings', { keyPath: 'key' })
        }
      },
    })
  return dbp
}

export const uid = () => crypto.randomUUID()

export async function listSongs(): Promise<SongMeta[]> {
  const all = await (await db()).getAll('songs')
  return all.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt || b.addedAt - a.addedAt)
}

export async function countLoopsBySong(): Promise<Record<string, number>> {
  const all = await (await db()).getAll('loops')
  const out: Record<string, number> = {}
  for (const l of all) out[l.songId] = (out[l.songId] ?? 0) + 1
  return out
}

export function titleFromFile(name: string) {
  return name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim() || t().app.untitled
}

export async function addSong(file: File): Promise<SongMeta> {
  const d = await db()
  const now = Date.now()
  const meta: SongMeta = {
    id: uid(),
    title: titleFromFile(file.name),
    fileName: file.name,
    mimeType: file.type,
    size: file.size,
    duration: 0,
    addedAt: now,
    lastOpenedAt: 0,
  }
  const tx = d.transaction(['songs', 'files'], 'readwrite')
  await Promise.all([tx.objectStore('songs').put(meta), tx.objectStore('files').put({ songId: meta.id, blob: file }), tx.done])
  return meta
}

export async function getSong(id: string) {
  return (await db()).get('songs', id)
}
export async function putSong(meta: SongMeta) {
  await (await db()).put('songs', meta)
}
export async function getFile(id: string) {
  return (await (await db()).get('files', id))?.blob
}

export async function deleteSong(id: string) {
  const d = await db()
  const tx = d.transaction(['songs', 'files', 'loops', 'songState'], 'readwrite')
  const loopKeys = await tx.objectStore('loops').index('bySong').getAllKeys(id)
  await Promise.all([
    tx.objectStore('songs').delete(id),
    tx.objectStore('files').delete(id),
    tx.objectStore('songState').delete(id),
    ...loopKeys.map((k) => tx.objectStore('loops').delete(k)),
    tx.done,
  ])
}

export async function getLoops(songId: string): Promise<Loop[]> {
  const all = await (await db()).getAllFromIndex('loops', 'bySong', songId)
  return all.sort((a, b) => a.order - b.order || a.createdAt - b.createdAt)
}
export async function putLoop(loop: Loop) {
  await (await db()).put('loops', loop)
}
export async function deleteLoop(id: string) {
  await (await db()).delete('loops', id)
}

export async function getSongState(songId: string) {
  return (await db()).get('songState', songId)
}
export async function putSongState(state: SongState) {
  await (await db()).put('songState', state)
}

export async function getAllForExport() {
  const d = await db()
  return { songs: await d.getAll('songs'), loops: await d.getAll('loops'), states: await d.getAll('songState') }
}
