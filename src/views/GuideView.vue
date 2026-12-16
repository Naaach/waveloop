<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { Play } from 'lucide-vue-next'
import PageHeader from '../components/PageHeader.vue'
import SiteFooter from '../components/SiteFooter.vue'
import { GUIDES } from '../guide'
import { settings } from '../stores/settings'
import { track } from '../analytics'

const g = computed(() => GUIDES[settings.locale] ?? GUIDES.es)
</script>

<template>
  <div class="page" :lang="g.lang">
    <PageHeader :title="g.h1" />

    <p class="lead">{{ g.intro }}</p>
    <RouterLink to="/" class="key cta" @click="track('guide-cta', { lang: g.lang })"><Play /> {{ g.cta }}</RouterLink>

    <section v-for="b in g.blocks" :key="b.h">
      <h2>{{ b.h }}</h2>
      <p v-for="p in b.p ?? []" :key="p">{{ p }}</p>
      <ul v-if="b.list">
        <li v-for="i in b.list" :key="i">{{ i }}</li>
      </ul>
      <ol v-if="b.steps" class="steps">
        <li v-for="s in b.steps" :key="s">{{ s }}</li>
      </ol>
    </section>

    <section class="faq">
      <h2>{{ g.faqTitle }}</h2>
      <details v-for="f in g.faq" :key="f.q">
        <summary>{{ f.q }}</summary>
        <p>{{ f.a }}</p>
      </details>
    </section>

    <SiteFooter />
  </div>
</template>

<style scoped>
.page {
  max-width: 720px;
  margin: 0 auto;
  padding: 0 18px;
}
.lead {
  font-size: 18px;
  line-height: 1.55;
  margin: 0 0 18px;
  color: var(--ink);
  max-width: 62ch;
}
.cta {
  display: inline-flex;
  margin-bottom: 34px;
  text-decoration: none;
}
section {
  margin-bottom: 28px;
}
h2 {
  margin: 0 0 8px;
  font-size: 18px;
  font-weight: 650;
  font-variation-settings: 'wdth' 114;
}
p,
li {
  color: var(--ink-2);
  line-height: 1.6;
  max-width: 66ch;
}
p {
  margin: 0 0 10px;
}
ul,
ol {
  margin: 0 0 10px;
  padding-left: 22px;
}
li {
  margin-bottom: 6px;
}
.steps li::marker {
  font-weight: 700;
  color: var(--ink);
}
.faq details {
  border-top: 1px solid var(--plate-line);
  padding: 12px 0;
}
.faq details:last-of-type {
  border-bottom: 1px solid var(--plate-line);
}
.faq summary {
  cursor: pointer;
  font-weight: 600;
  color: var(--ink);
  list-style-position: outside;
}
.faq details p {
  margin: 8px 0 0;
}
</style>
