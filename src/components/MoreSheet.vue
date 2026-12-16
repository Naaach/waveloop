<script setup lang="ts">
import { ref } from 'vue'
import { Download, Upload, Settings, Keyboard } from 'lucide-vue-next'
import BottomSheet from './BottomSheet.vue'
import TrainingSettings from './TrainingSettings.vue'
import TuningPanel from './TuningPanel.vue'
import { exportLoops, importLoops } from '../stores/player'
import { m } from '../i18n'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()
const fileInput = ref<HTMLInputElement>()
function onImport(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (f) void importLoops(f)
  ;(e.target as HTMLInputElement).value = ''
}
</script>

<template>
  <BottomSheet :open="open" :title="m.more.title" @close="emit('close')">
    <section class="sec">
      <h3 class="sub">{{ m.more.practice }}</h3>
      <TrainingSettings />
    </section>
    <section class="sec">
      <TuningPanel flat />
    </section>
    <section class="sec">
      <h3 class="sub">{{ m.more.loopsFile }}</h3>
      <p class="note">{{ m.more.loopsFileHint }}</p>
      <div class="row">
        <button class="key small" @click="exportLoops"><Download /> {{ m.loops.export }}</button>
        <button class="key small" @click="fileInput?.click()"><Upload /> {{ m.loops.import }}</button>
        <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="onImport" />
      </div>
    </section>
    <nav class="links">
      <RouterLink to="/ajustes" class="flat"><Settings /> {{ m.footer.settings }}</RouterLink>
      <RouterLink to="/atajos" class="flat"><Keyboard /> {{ m.footer.shortcuts }}</RouterLink>
    </nav>
  </BottomSheet>
</template>

<style scoped>
.sec {
  padding: 14px 0;
  border-bottom: 1px solid var(--plate-line);
}
.sub {
  margin: 0 0 10px;
  font-size: 15px;
  font-weight: 650;
  font-variation-settings: 'wdth' 114;
}
.note {
  margin: -4px 0 10px;
  font-size: 13px;
  color: var(--ink-3);
}
.row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.links {
  display: flex;
  gap: 4px;
  padding-top: 10px;
  margin-left: -10px;
}
.links a {
  text-decoration: none;
}
</style>
