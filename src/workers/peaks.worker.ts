/// <reference lib="webworker" />
import { buildPeaks, type PeaksData } from '../waveform/peaks'

self.onmessage = (e: MessageEvent<{ mono: Float32Array; sampleRate: number }>) => {
  const { mono, sampleRate } = e.data
  const data: PeaksData = buildPeaks(mono, sampleRate)
  const transfer: Transferable[] = [mono.buffer, data.overview.buffer]
  for (const l of data.levels) transfer.push(l.min.buffer, l.max.buffer)
  ;(self as unknown as Worker).postMessage({ mono, peaks: data }, transfer)
}
