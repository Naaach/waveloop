import SignalsmithStretch from 'signalsmith-stretch'

/**
 * Bucle precalculado: A–B procesado una sola vez (velocidad y afinación) y
 * preparado para sonar en bucle nativo, sin cortes.
 *
 * - Se procesa A–B con contexto real alrededor (0,6 s antes de A y 0,4 s después
 *   de B), así el estirador nunca ve un salto: trabaja con audio continuo.
 * - El empalme B→A se resuelve con un fundido de potencia constante entre el
 *   final del bucle y el audio que había justo antes de A: al volver a A, la
 *   onda continúa como si la canción siguiera ahí.
 * - Al 100 % y sin cambio de afinación no se procesa nada: es el audio original.
 */

const PRE = 0.6
const POST = 0.4

export interface LoopKey {
  a: number
  b: number
  rate: number
  semitones: number
}

export const keyOf = (k: LoopKey) => `${k.a.toFixed(5)}|${k.b.toFixed(5)}|${k.rate.toFixed(5)}|${k.semitones.toFixed(4)}`
export const isPlain = (rate: number, semitones: number) => Math.abs(rate - 1) < 1e-6 && Math.abs(semitones) < 1e-6

/** Copia [from, to) de un canal con ceros fuera de la canción. */
function slice(src: Float32Array, from: number, to: number): Float32Array {
  const out = new Float32Array(to - from)
  const s0 = Math.max(0, from), s1 = Math.min(src.length, to)
  if (s1 > s0) out.set(src.subarray(s0, s1), s0 - from)
  return out
}

async function stretchOffline(
  inputs: Float32Array[],
  sampleRate: number,
  rate: number,
  semitones: number,
  opts: { start?: number; loopStart?: number; loopEnd?: number; seconds?: number } = {},
): Promise<Float32Array[]> {
  const outLen = opts.seconds ? Math.ceil(opts.seconds * sampleRate) : Math.ceil(inputs[0].length / rate) + 128
  const off = new OfflineAudioContext(2, outLen, sampleRate)
  const node = await SignalsmithStretch(off, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] })
  // Sin prisa de tiempo real: el preset de máxima calidad.
  await node.configure({ blockMs: null, preset: 'default' })
  node.connect(off.destination)
  await node.addBuffers(inputs, inputs.map((c) => c.buffer))
  await node.schedule({ output: 0, outputTime: 0, active: true, input: opts.start ?? 0, rate, semitones, loopStart: opts.loopStart ?? 0, loopEnd: opts.loopEnd ?? 0 })
  const rendered = await off.startRendering()
  return [rendered.getChannelData(0), rendered.getChannelData(1)]
}

function prepare(song: AudioBuffer, key: LoopKey) {
  const sr = song.sampleRate
  const i0 = Math.round((key.a - PRE) * sr)
  const i1 = Math.round((key.b + POST) * sr)
  const chans = [song.getChannelData(0), song.getChannelData(Math.min(1, song.numberOfChannels - 1))]
  return { sr, i0, inputs: chans.map((c) => slice(c, i0, i1)) }
}

/** Monta el búfer final: A–B de la salida + fundido del empalme con lo de antes de A. */
function assemble(out: Float32Array[], key: LoopKey, sr: number, i0: number, plain: boolean): AudioBuffer {
  const aIdx = Math.round(key.a * sr) - i0
  const sA = Math.round(aIdx / key.rate) // dónde cae A en la salida
  const P = Math.max(1, Math.round(((key.b - key.a) / key.rate) * sr)) // duración del bucle en muestras
  // Fundido del empalme: corto si es audio original, algo más largo si está procesado.
  const N = Math.max(0, Math.min(Math.round((plain ? 0.006 : 0.02) * sr), Math.floor(P / 2), sA))
  const buf = new AudioBuffer({ length: P, numberOfChannels: 2, sampleRate: sr })
  for (let c = 0; c < 2; c++) {
    const src = out[c]
    const y = new Float32Array(P)
    y.set(src.subarray(sA, Math.min(src.length, sA + P)))
    for (let j = 0; j < N; j++) {
      const w = ((j + 0.5) / N) * (Math.PI / 2)
      const k = P - N + j
      // final del bucle ↘ + audio de justo antes de A ↗ → al volver a A, continuidad
      y[k] = (src[sA + k] ?? 0) * Math.cos(w) + (src[sA - N + j] ?? 0) * Math.sin(w)
    }
    buf.copyToChannel(y, c)
  }
  return buf
}

/** Bucle con el audio original (100 %, sin afinación): inmediato. */
export function buildPlainLoop(song: AudioBuffer, key: LoopKey): AudioBuffer {
  const { sr, i0, inputs } = prepare(song, key)
  return assemble(inputs, { ...key, rate: 1 }, sr, i0, true)
}

/**
 * El estirador reconstruye las fases y, tras una vuelta, no vuelven exactamente a
 * donde empezaron. Se busca, a ±12 ms del periodo teórico, el corte en el que la
 * salida "rima" consigo misma (máxima correlación con el inicio del bucle).
 */
function alignPeriod(out: Float32Array[], sA: number, P0: number, sr: number): number {
  // Ventana centrada en el punto de fundido (20 ms antes del corte y 20 ms después)
  const H = Math.min(Math.round(0.02 * sr), sA)
  const W = 2 * H
  const D = Math.min(Math.round(0.012 * sr), Math.floor(P0 / 4))
  const m = (i: number) => ((out[0][i] ?? 0) + (out[1][i] ?? 0)) * 0.5
  const ref = new Float32Array(W)
  let refE = 0
  for (let i = 0; i < W; i++) {
    ref[i] = m(sA - H + i)
    refE += ref[i] * ref[i]
  }
  if (refE < 1e-9) return P0
  let best = P0, bestC = -Infinity
  for (let d = -D; d <= D; d++) {
    let c = 0, e = 0
    const o = sA + P0 + d - H
    for (let i = 0; i < W; i++) {
      const v = m(o + i)
      c += v * ref[i]
      e += v * v
    }
    const nc = c / Math.sqrt(refE * Math.max(e, 1e-12))
    if (nc > bestC) {
      bestC = nc
      best = P0 + d
    }
  }
  return best
}

/**
 * Bucle procesado (velocidad / afinación) en un OfflineAudioContext, con la máxima calidad.
 *
 * Se usa el propio bucle del estirador (el mismo mecanismo que en tiempo real: al
 * llegar a B salta a A leyendo el audio real de alrededor, sin chasquido) y se graba
 * una vuelta completa empezando en la MITAD del bucle. El corte del búfer queda así
 * en una zona continua, se alinea en fase y se funde; luego se rota para empezar en A.
 */
export async function renderLoop(song: AudioBuffer, key: LoopKey): Promise<AudioBuffer> {
  if (isPlain(key.rate, key.semitones)) return buildPlainLoop(song, key)
  const { sr, i0, inputs } = prepare(song, key) // audio real de A−0,6 s a B+0,4 s
  const a = (Math.round(key.a * sr) - i0) / sr // A y B dentro de este trozo (s)
  const L = (Math.round(key.b * sr) - Math.round(key.a * sr)) / sr
  const mid = a + L / 2
  const warm = 0.5
  const start = Math.max(0, mid - warm)
  const tM = (mid - start) / key.rate // salida: primera vez que pasa por la mitad
  const P0 = Math.max(1, Math.round((L / key.rate) * sr))
  const seconds = tM + P0 / sr + 0.2
  const out = await stretchOffline(inputs, sr, key.rate, key.semitones, { start, loopStart: a, loopEnd: a + L, seconds })
  const sM = Math.round(tM * sr)
  const P = alignPeriod(out, sM, P0, sr)
  const N = Math.max(0, Math.min(Math.round(0.02 * sr), Math.floor(P / 2), sM))
  const rot = Math.min(P - 1, Math.round(((L / 2) / key.rate) * sr)) // de la mitad a A
  const buf = new AudioBuffer({ length: P, numberOfChannels: 2, sampleRate: sr })
  for (let c = 0; c < 2; c++) {
    const src = out[c]
    const z = new Float32Array(P)
    z.set(src.subarray(sM, Math.min(src.length, sM + P)))
    for (let j = 0; j < N; j++) {
      const w = (j + 0.5) / N
      const k = P - N + j
      z[k] = (src[sM + k] ?? 0) * (1 - w) + (src[sM - N + j] ?? 0) * w
    }
    const y = new Float32Array(P)
    y.set(z.subarray(rot), 0)
    y.set(z.subarray(0, rot), P - rot)
    buf.copyToChannel(y, c)
  }
  return buf
}
