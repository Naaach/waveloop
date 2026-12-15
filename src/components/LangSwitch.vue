<script setup lang="ts">
import { settings } from '../stores/settings'
import { LOCALES, m } from '../i18n'
</script>

<template>
  <div class="keyrow lang" role="radiogroup" :aria-label="m.common.language">
    <button
      v-for="l in LOCALES"
      :key="l.code"
      class="key small"
      :class="{ down: settings.locale === l.code }"
      role="radio"
      :aria-checked="settings.locale === l.code"
      :lang="l.code"
      :title="l.label"
      @click="settings.locale = l.code"
    >
      {{ l.code.toUpperCase() }}
    </button>
  </div>
</template>

<style scoped>
.lang {
  flex: none;
}
.lang .key {
  --h: 30px;
  min-width: 40px;
  padding: 0 8px;
  font-size: 12px;
  font-weight: 650;
  font-variation-settings: 'wdth' 112;
}
</style>
