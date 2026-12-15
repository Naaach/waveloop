import type { Loop, SongMeta } from './db'

/** Formato de intercambio de bucles: Título.waveloop.json (SPEC §8.1). */
export interface LoopFile {
  format: 'waveloop-loops'
  version: 1
  song: { title: string; duration: number; fileName: string }
  loops: { name: string; a: number; b: number; color: number; order: number }[]
  rate?: number
  tuning?: { fromHz: number; toHz: number }
}

export function buildLoopFile(song: SongMeta, loops: Loop[], rate: number, tuning: { fromHz: number; toHz: number }): LoopFile {
  return {
    format: 'waveloop-loops',
    version: 1,
    song: { title: song.title, duration: +song.duration.toFixed(3), fileName: song.fileName },
    loops: loops.map((l, i) => ({ name: l.name, a: +l.a.toFixed(4), b: +l.b.toFixed(4), color: l.color, order: i })),
    rate,
    tuning,
  }
}

export function parseLoopFile(text: string): LoopFile {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('El archivo no es un JSON válido.')
  }
  const f = data as Partial<LoopFile>
  if (f?.format !== 'waveloop-loops') throw new Error('No es un archivo de bucles de WaveLoop.')
  if (f.version !== 1) throw new Error(`Versión de archivo no soportada (${String(f.version)}).`)
  if (!Array.isArray(f.loops)) throw new Error('El archivo no contiene bucles.')
  const loops = f.loops.filter(
    (l) => l && typeof l.a === 'number' && typeof l.b === 'number' && Number.isFinite(l.a) && Number.isFinite(l.b) && l.b > l.a,
  )
  return {
    format: 'waveloop-loops',
    version: 1,
    song: { title: String(f.song?.title ?? ''), duration: Number(f.song?.duration ?? 0), fileName: String(f.song?.fileName ?? '') },
    loops: loops.map((l, i) => ({ name: String(l.name || `Bucle ${i + 1}`), a: l.a, b: l.b, color: Number(l.color) || 0, order: i })),
    rate: typeof f.rate === 'number' ? f.rate : undefined,
    tuning: f.tuning && typeof f.tuning.fromHz === 'number' && typeof f.tuning.toHz === 'number' ? f.tuning : undefined,
  }
}

export function safeFileName(title: string) {
  return (title.replace(/[^\p{L}\p{N} ._-]+/gu, '').trim() || 'bucles') + '.waveloop.json'
}

/** Comparte el archivo (móvil) o lo descarga. */
export async function shareOrDownload(name: string, text: string) {
  const file = new File([text], name, { type: 'application/json' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ files: [file], title: name })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
