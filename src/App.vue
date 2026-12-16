<script setup lang="ts">
import { track } from './analytics'
import { ui, dismissToast, toast } from './stores/ui'
import { useRegisterSW } from 'virtual:pwa-register/vue'
import { t, m } from './i18n'
import { watch } from 'vue'

const { needRefresh, updateServiceWorker } = useRegisterSW()
watch(needRefresh, (v) => {
  if (v) toast(t().app.newVersion, { sticky: true, action: { label: t().app.reload, run: () => (track('app-update'), updateServiceWorker(true)) } })
})
</script>

<template>
  <RouterView />
  <div class="toasts" aria-live="polite">
    <TransitionGroup name="toast">
      <div v-for="t in ui.toasts" :key="t.id" class="toast">
        <span>{{ t.text }}</span>
        <button v-if="t.action" class="key small" @click="t.action.run()">{{ t.action.label }}</button>
        <button class="flat close" :aria-label="m.common.close" @click="dismissToast(t.id)">✕</button>
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toasts {
  position: fixed;
  left: 50%;
  bottom: calc(16px + env(safe-area-inset-bottom));
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  gap: 8px;
  z-index: 100;
  width: min(440px, calc(100vw - 24px));
}
.toast {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 8px 8px 14px;
  border-radius: 12px;
  background: var(--ink);
  color: var(--page);
  box-shadow: 0 12px 30px -10px rgba(0, 0, 0, 0.4);
  font-size: 14px;
}
.toast span {
  flex: 1;
}
.close {
  color: inherit;
}
.close:hover {
  background: rgba(127, 127, 127, 0.25);
  color: inherit;
}
.toast-enter-active,
.toast-leave-active {
  transition: all var(--t-base) var(--ease);
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(10px);
}
</style>
