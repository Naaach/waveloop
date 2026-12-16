<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { LEGAL } from '../legal'
import { m } from '../i18n'
import LangSwitch from './LangSwitch.vue'
import { GUIDES } from '../guide'
import { settings } from '../stores/settings'
import { track } from '../analytics'
</script>

<template>
  <footer class="footer">
    <nav class="links" :aria-label="m.footer.settings">
      <RouterLink :to="GUIDES[settings.locale].path">{{ m.footer.guide }}</RouterLink>
      <RouterLink to="/ajustes">{{ m.footer.settings }}</RouterLink>
      <RouterLink to="/atajos">{{ m.footer.shortcuts }}</RouterLink>
      <RouterLink to="/legal">{{ m.footer.legal }}</RouterLink>
    </nav>
    <div class="right">
      <p class="made">
        {{ m.footer.local }} {{ m.footer.madeBy }}
        <a :href="LEGAL.website" target="_blank" rel="noopener" @click="track('outbound', { where: 'footer' })">{{ LEGAL.websiteLabel }}</a>
      </p>
      <LangSwitch />
    </div>
  </footer>
</template>

<style scoped>
.footer {
  margin-top: 28px;
  padding: 18px 4px calc(18px + env(safe-area-inset-bottom));
  border-top: 1px solid var(--plate-line);
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px 24px;
  font-size: 13px;
  color: var(--ink-3);
}
.links {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 18px;
}
a {
  color: var(--ink-2);
  text-decoration: none;
  text-underline-offset: 3px;
}
a:hover {
  color: var(--ink);
  text-decoration: underline;
}
.made {
  margin: 0;
}
.right {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}
.made a {
  font-weight: 650;
  font-style: italic;
  font-variation-settings: 'wdth' 118;
  color: var(--ink);
}
</style>
