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

watch(
  () => props.open,
  async (o) => {
    await nextTick()
    const d = dlg.value
    if (!d) return
    if (o && !d.open) props.modal ? d.showModal() : d.show()
    else if (!o && d.open) d.close()
  },
  { immediate: true },
)
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.open) {
    e.preventDefault()
    emit('close')
  }
}
window.addEventListener('keydown', onKey)
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
function onBackdrop(e: MouseEvent) {
  if (e.target === dlg.value) emit('close')
}
</script>

<template>
  <dialog ref="dlg" class="sheet" :class="{ modeless: !modal }" :aria-label="title" @cancel.prevent="emit('close')" @click="onBackdrop">
    <div class="inner">
      <header class="head">
        <h2 class="legend">{{ title }}</h2>
        <button class="flat" :aria-label="m.common.close" @click="emit('close')"><X /></button>
      </header>
      <div class="body">
        <slot />
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.sheet {
  margin: auto auto 0;
  padding: 0;
  border: none;
  width: min(640px, 100vw);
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
.sheet.modeless {
  position: fixed;
  inset: auto 0 0 0;
  z-index: 60;
}
@media (min-width: 720px) {
  .sheet {
    margin-bottom: 16px;
    border-radius: 22px;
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
