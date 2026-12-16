<script setup lang="ts">
/**
 * Hoja inferior. `modal` oscurece el fondo y bloquea la página (panel «Más»);
 * sin `modal`, la onda sigue visible y usable detrás (ajuste fino de A/B).
 */
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
import { m } from '../i18n'

const props = withDefaults(defineProps<{ open: boolean; title: string; modal?: boolean }>(), { modal: true })
const emit = defineEmits<{ close: [] }>()
const dlg = ref<HTMLDialogElement>()
const closing = ref(false)
/** Desplazamiento al arrastrar la hoja hacia abajo (px). */
const dragY = ref(0)
let drag: { id: number; y0: number; t0: number; lastY: number; lastT: number } | null = null

const reduce = () => document.documentElement.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches

/** Cerrar deslizando la hoja hacia abajo y avisar al terminar. */
function requestClose() {
  if (closing.value) return
  if (reduce() || !dlg.value) {
    dragY.value = 0
    emit('close')
    return
  }
  closing.value = true
  window.setTimeout(() => {
    closing.value = false
    dragY.value = 0
    emit('close')
  }, 200)
}

// Asa: arrastrar hacia abajo para cerrar (como cualquier hoja de móvil)
function onGrab(e: PointerEvent) {
  if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return
  drag = { id: e.pointerId, y0: e.clientY, t0: e.timeStamp, lastY: e.clientY, lastT: e.timeStamp }
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}
function onGrabMove(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  const dy = e.clientY - drag.y0
  // Hacia arriba ofrece resistencia; hacia abajo sigue al dedo
  dragY.value = dy > 0 ? dy : -Math.sqrt(-dy) * 2
  drag.lastY = e.clientY
  drag.lastT = e.timeStamp
}
function onGrabEnd(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  const h = dlg.value?.offsetHeight ?? 400
  const dt = Math.max(1, e.timeStamp - drag.t0)
  const speed = (e.clientY - drag.y0) / dt // px/ms
  drag = null
  if (dragY.value > Math.min(140, h * 0.3) || (speed > 0.6 && dragY.value > 24)) requestClose()
  else dragY.value = 0
}

watch(
  () => props.open,
  async (o) => {
    await nextTick()
    const d = dlg.value
    if (!d) return
    if (o && !d.open) {
      dragY.value = 0
      closing.value = false
      props.modal ? d.showModal() : d.show()
    } else if (!o && d.open) d.close()
  },
  { immediate: true },
)
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.open) {
    e.preventDefault()
    requestClose()
  }
}
window.addEventListener('keydown', onKey)
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
function onBackdrop(e: MouseEvent) {
  if (e.target === dlg.value) requestClose()
}
</script>

<template>
  <dialog
    ref="dlg"
    class="sheet"
    :class="{ modeless: !modal, closing, dragging: dragY !== 0 }"
    :style="dragY ? { transform: `translateY(${dragY}px)` } : undefined"
    :aria-label="title"
    @cancel.prevent="requestClose"
    @click="onBackdrop"
  >
    <div class="inner">
      <header class="head" @pointerdown="onGrab" @pointermove="onGrabMove" @pointerup="onGrabEnd" @pointercancel="onGrabEnd">
        <h2 class="legend">{{ title }}</h2>
        <button class="flat" :aria-label="m.common.close" @click="requestClose"><X /></button>
      </header>
      <div class="body">
        <slot />
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.sheet {
  margin: auto 0 0;
  padding: 0;
  border: none;
  width: 100%;
  max-width: 100%;
  max-height: 86dvh;
  border-radius: 22px 22px 0 0;
  background: var(--page);
  color: var(--ink);
  box-shadow: 0 -18px 50px -20px rgba(0, 0, 0, 0.45), 0 0 0 1px var(--shell-edge);
  overflow: hidden;
}
.sheet[open] {
  animation: up var(--t-base) var(--ease);
}
.sheet::backdrop {
  background: rgba(10, 10, 12, 0.35);
  backdrop-filter: blur(2px);
}
.sheet.dragging {
  transition: none;
}
.sheet:not(.dragging) {
  transition: transform 200ms var(--ease);
}
.sheet.closing {
  transform: translateY(105%) !important;
}
.sheet.closing::backdrop {
  opacity: 0;
}
.sheet::backdrop {
  transition: opacity 200ms linear;
}
.sheet.modeless {
  position: fixed;
  inset: auto 0 0 0;
  z-index: 60;
}
@media (min-width: 720px) {
  .sheet {
    margin: auto auto 16px;
    width: min(640px, calc(100vw - 32px));
    border-radius: 22px;
  }
  .sheet.closing {
    transform: translateY(calc(100% + 16px)) !important;
  }
}
@keyframes up {
  from {
    transform: translateY(24px);
    opacity: 0;
  }
}
.inner {
  display: flex;
  flex-direction: column;
  max-height: 86dvh;
}
.head {
  /* toda la cabecera hace de asa para arrastrar */
  touch-action: none;
  cursor: grab;
  user-select: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 12px 8px 20px;
}
.head::before {
  /* asa de la hoja */
  content: '';
  position: absolute;
  left: 50%;
  top: 6px;
  width: 36px;
  height: 4px;
  margin-left: -18px;
  border-radius: 2px;
  background: var(--groove);
}
.body {
  overflow-y: auto;
  padding: 4px 20px calc(20px + env(safe-area-inset-bottom));
  overscroll-behavior: contain;
}
</style>
