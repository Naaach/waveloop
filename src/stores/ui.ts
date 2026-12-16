import { reactive } from 'vue'

export const ui = reactive({
  /** Hoja de ajuste fino abierta para A o B (null = cerrada). */
  marker: null as 'a' | 'b' | null,
  toasts: [] as { id: number; text: string; action?: { label: string; run: () => void }; sticky?: boolean }[],
})

let nextId = 1
export function toast(text: string, opts: { action?: { label: string; run: () => void }; sticky?: boolean; ms?: number } = {}) {
  const id = nextId++
  ui.toasts.push({ id, text, action: opts.action, sticky: opts.sticky })
  if (!opts.sticky) setTimeout(() => dismissToast(id), opts.ms ?? 3500)
  return id
}
export function dismissToast(id: number) {
  const i = ui.toasts.findIndex((t) => t.id === id)
  if (i >= 0) ui.toasts.splice(i, 1)
}
