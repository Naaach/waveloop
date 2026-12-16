<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Download, Trash2, RefreshCw, ShieldCheck } from 'lucide-vue-next'
import { settings, resetSettings } from '../stores/settings'
import { getAllForExport, deleteSong, listSongs } from '../data/db'
import { buildLibraryFile, shareOrDownload } from '../data/loopFile'
import { toast } from '../stores/ui'
import PageHeader from '../components/PageHeader.vue'
import SiteFooter from '../components/SiteFooter.vue'
import { track } from '../analytics'
import SlideSwitch from '../components/SlideSwitch.vue'
import LangSwitch from '../components/LangSwitch.vue'
import { m } from '../i18n'

const version = __APP_VERSION__
const usage = ref<{ used: number; quota: number } | null>(null)
const persisted = ref<boolean | null>(null)
const songCount = ref(0)

const fmt = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(0.1, b / 1e6).toFixed(1)} MB`)
const usageText = computed(() => {
  if (!usage.value) return m.value.settings.usageUnknown
  return m.value.settings.usage(fmt(usage.value.used), fmt(usage.value.quota))
})

async function refresh() {
  songCount.value = (await listSongs()).length
  if (navigator.storage?.estimate) {
    const e = await navigator.storage.estimate()
    usage.value = { used: e.usage ?? 0, quota: e.quota ?? 0 }
  }
  if (navigator.storage?.persisted) persisted.value = await navigator.storage.persisted()
}
onMounted(refresh)

async function askPersist() {
  const ok = await navigator.storage?.persist?.()
  persisted.value = !!ok
  toast(ok ? m.value.settings.persistOk : m.value.settings.persistNo)
}

async function exportAll() {
  const { songs, loops, states } = await getAllForExport()
  if (!loops.length) {
    toast(m.value.settings.noLoops)
    return
  }
  const data = buildLibraryFile(songs, loops, states)
  const date = new Date().toISOString().slice(0, 10)
  await shareOrDownload(m.value.settings.backupFile(date), JSON.stringify(data, null, 2))
  track('library-export', { loops: loops.length })
}

async function deleteAll() {
  if (!songCount.value) return
  if (!confirm(m.value.settings.deleteAllConfirm(songCount.value))) return
  for (const s of await listSongs()) await deleteSong(s.id)
  toast(m.value.settings.deletedAll)
  track('data-delete')
  await refresh()
}

async function checkUpdate() {
  const reg = await navigator.serviceWorker?.getRegistration()
  if (!reg) {
    toast(m.value.settings.updateDevOnly)
    return
  }
  await reg.update()
  toast(reg.waiting || reg.installing ? m.value.settings.updateFound : m.value.settings.upToDate)
}

function reset() {
  if (confirm(m.value.settings.resetConfirm)) resetSettings()
}
</script>

<template>
  <div class="page">
    <PageHeader :title="m.settings.title" />

    <section class="plate">
      <h2 class="legend">{{ m.settings.appearance }}</h2>
      <div class="row">
        <div class="text">
          <span class="name">{{ m.settings.language }}</span>
          <span class="hint">{{ m.settings.languageHint }}</span>
        </div>
        <LangSwitch />
      </div>
      <div class="row">
        <div class="text">
          <span class="name">{{ m.settings.theme }}</span>
          <span class="hint">{{ m.settings.themeHint }}</span>
        </div>
        <div class="keyrow" role="radiogroup" :aria-label="m.settings.theme">
          <button
            v-for="o in ([['auto', m.settings.themeAuto], ['light', m.settings.themeLight], ['dark', m.settings.themeDark]] as const)"
            :key="o[0]"
            class="key small"
            :class="{ down: settings.theme === o[0] }"
            role="radio"
            :aria-checked="settings.theme === o[0]"
            @click="settings.theme = o[0]"
          >
            {{ o[1] }}
          </button>
        </div>
      </div>
      <div class="row">
        <div class="text">
          <span class="name">{{ m.settings.motion }}</span>
          <span class="hint">{{ m.settings.motionHint }}</span>
        </div>
        <SlideSwitch :model-value="settings.motion === 'reduce'" :label="m.settings.motion" @update:model-value="(v) => (settings.motion = v ? 'reduce' : 'auto')" />
      </div>
    </section>

    <section class="plate">
      <h2 class="legend">{{ m.settings.playback }}</h2>
      <div class="row">
        <div class="text">
          <span class="name">{{ m.settings.prerender }}</span>
          <span class="hint">{{ m.settings.prerenderHint }}</span>
        </div>
        <SlideSwitch v-model="settings.prerender" :label="m.settings.prerender" />
      </div>
      <div class="row">
        <div class="text">
          <span class="name">{{ m.settings.skip }}</span>
          <span class="hint">{{ m.settings.skipHint }}</span>
        </div>
        <div class="keyrow" role="radiogroup" :aria-label="m.settings.skipAria">
          <button v-for="sec in ([2, 5, 10] as const)" :key="sec" class="key small tnum" :class="{ down: settings.skipSeconds === sec }" role="radio" :aria-checked="settings.skipSeconds === sec" @click="settings.skipSeconds = sec">{{ sec }} s</button>
        </div>
      </div>
      <div class="row">
        <div class="text">
          <span class="name">{{ m.settings.follow }}</span>
          <span class="hint">{{ m.settings.followHint }}</span>
        </div>
        <SlideSwitch v-model="settings.followByDefault" :label="m.settings.follow" />
      </div>
      <div class="row">
        <div class="text">
          <span class="name">{{ m.settings.snap }}</span>
          <span class="hint">{{ m.settings.snapHint }}</span>
        </div>
        <SlideSwitch v-model="settings.snapByDefault" :label="m.settings.snap" />
      </div>
    </section>

    <section class="plate">
      <h2 class="legend">{{ m.settings.storage }}</h2>
      <p class="intro">{{ m.settings.storageIntro }}</p>
      <div class="row">
        <div class="text">
          <span class="name tnum">{{ m.settings.songs(songCount) }}</span>
          <span class="hint tnum">{{ usageText }}</span>
        </div>
      </div>
      <div class="row">
        <div class="text">
          <span class="name">{{ m.settings.persist }}</span>
          <span class="hint">{{ persisted ? m.settings.persistOn : m.settings.persistOff }}</span>
        </div>
        <button v-if="!persisted" class="key small" @click="askPersist"><ShieldCheck /> {{ m.settings.persistButton }}</button>
      </div>
      <div class="row">
        <div class="text">
          <span class="name">{{ m.settings.backup }}</span>
          <span class="hint">{{ m.settings.backupHint }}</span>
        </div>
        <button class="key small" @click="exportAll"><Download /> {{ m.settings.exportButton }}</button>
      </div>
      <div class="row">
        <div class="text">
          <span class="name">{{ m.settings.deleteAll }}</span>
          <span class="hint">{{ m.settings.deleteAllHint }}</span>
        </div>
        <button class="key small danger-key" :disabled="!songCount" @click="deleteAll"><Trash2 /> {{ m.settings.deleteAllButton }}</button>
      </div>
    </section>

    <section class="plate">
      <h2 class="legend">{{ m.settings.about }}</h2>
      <div class="row">
        <div class="text">
          <span class="name tnum">WaveLoop {{ version }}</span>
          <span class="hint">{{ m.settings.aboutHint }}</span>
        </div>
        <button class="key small" @click="checkUpdate"><RefreshCw /> {{ m.settings.checkUpdate }}</button>
      </div>
      <div class="row">
        <div class="text">
          <span class="name">{{ m.settings.analytics }}</span>
          <span class="hint">{{ m.settings.analyticsHint }}</span>
        </div>
        <SlideSwitch v-model="settings.analytics" :label="m.settings.analytics" />
      </div>
      <div class="row links">
        <RouterLink to="/atajos">{{ m.footer.shortcuts }}</RouterLink>
        <RouterLink to="/legal">{{ m.footer.legal }}</RouterLink>
        <button class="flat" @click="reset">{{ m.settings.reset }}</button>
      </div>
    </section>

    <SiteFooter />
  </div>
</template>

<style scoped>
.page {
  max-width: 760px;
  margin: 0 auto;
  padding: 0 14px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.plate .legend {
  margin-bottom: 6px;
}
.intro {
  margin: 0 0 4px;
  font-size: 14px;
  color: var(--ink-2);
}
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 0;
  border-bottom: 1px solid var(--plate-line);
}
.row:last-child {
  border-bottom: none;
  padding-bottom: 2px;
}
.text {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.name {
  font-weight: 600;
}
.hint {
  font-size: 13px;
  color: var(--ink-3);
  max-width: 54ch;
}
.keyrow,
.row > .key {
  flex: none;
}
.keyrow .key {
  padding: 0 12px;
}
.danger-key:hover {
  color: var(--led);
}
.links {
  justify-content: flex-start;
  flex-wrap: wrap;
  gap: 6px 20px;
}
.links a {
  color: var(--ink-2);
  text-underline-offset: 3px;
}
.links .flat {
  margin-left: auto;
}
@media (max-width: 560px) {
  .row:has(.keyrow) {
    flex-direction: column;
    align-items: stretch;
  }
  .keyrow {
    width: 100%;
  }
}
</style>
