import { reactive } from 'vue'

export const ui = reactive({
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
