<script setup lang="ts">
import { LEGAL } from '../legal'
import PageHeader from '../components/PageHeader.vue'
import SiteFooter from '../components/SiteFooter.vue'
import { m } from '../i18n'
</script>

<template>
  <div class="page">
    <PageHeader :title="m.legal.title" />

    <p class="lead">
      {{ m.legal.summary }} <strong>{{ m.legal.leadStrong }}</strong> {{ m.legal.lead }}
    </p>

    <section>
      <h2>{{ m.legal.whoTitle }}</h2>
      <p>
        {{ m.legal.who(LEGAL.owner) }}
        (<a :href="LEGAL.website" target="_blank" rel="noopener">{{ LEGAL.websiteLabel }}</a>).
        {{ m.legal.contact }}<template v-if="LEGAL.email"> {{ m.legal.contactOr }} <a :href="`mailto:${LEGAL.email}`">{{ LEGAL.email }}</a></template>.
      </p>
      <dl v-if="LEGAL.taxId || LEGAL.address" class="data">
        <template v-if="LEGAL.taxId"><dt>{{ m.legal.taxId }}</dt><dd>{{ LEGAL.taxId }}</dd></template>
        <template v-if="LEGAL.address"><dt>{{ m.legal.address }}</dt><dd>{{ LEGAL.address }}</dd></template>
      </dl>
    </section>

    <section>
      <h2>{{ m.legal.localTitle }}</h2>
      <p>{{ m.legal.local1 }}</p>
      <p>{{ m.legal.local2 }}</p>
    </section>

    <section>
      <h2>{{ m.legal.dataTitle }}</h2>
      <ul>
        <li v-for="d in m.legal.data" :key="d[0]"><strong>{{ d[0] }}</strong> {{ d[1] }}</li>
      </ul>
      <p>{{ m.legal.delete1 }} <RouterLink to="/ajustes">{{ m.legal.deleteLink }}</RouterLink>{{ m.legal.delete2 }}</p>
    </section>

    <section>
      <h2>{{ m.legal.analyticsTitle }}</h2>
      <p>{{ m.legal.analytics1 }}</p>
      <p>{{ m.legal.analytics2 }}</p>
      <p>
        {{ m.legal.analytics3 }} <RouterLink to="/ajustes">{{ m.legal.analyticsLink }}</RouterLink>{{ m.legal.analytics4 }}
        <a href="https://umami.is/privacy" target="_blank" rel="noopener">{{ m.legal.analyticsPolicy }}</a>.
      </p>
      <p>{{ m.legal.noCookies }}</p>
    </section>

    <section>
      <h2>{{ m.legal.hostingTitle }}</h2>
      <p>
        {{ m.legal.hosting1 }}
        <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener">{{ m.legal.hostingLink }}</a>{{ m.legal.hosting2 }}
      </p>
    </section>

    <section>
      <h2>{{ m.legal.exportTitle }}</h2>
      <p>{{ m.legal.export }}</p>
    </section>

    <section>
      <h2>{{ m.legal.musicTitle }}</h2>
      <p>{{ m.legal.music }}</p>
    </section>

    <section>
      <h2>{{ m.legal.termsTitle }}</h2>
      <p>{{ m.legal.terms }}</p>
    </section>

    <p class="updated">{{ m.legal.updated(m.legal.date) }}</p>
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
  font-size: 17px;
  line-height: 1.55;
  margin: 0 0 30px;
  padding: 16px 18px;
  border-radius: var(--r-plate);
  background: var(--shell);
  box-shadow: inset 0 1px 0 var(--shell-light), 0 0 0 1px var(--shell-edge);
}
section {
  margin-bottom: 26px;
}
h2 {
  margin: 0 0 8px;
  font-size: 17px;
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
ul {
  margin: 0 0 10px;
  padding-left: 20px;
}
strong {
  color: var(--ink);
}
a {
  color: var(--ink);
  text-underline-offset: 3px;
}
.data {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 16px;
  color: var(--ink-2);
}
.data dt {
  color: var(--ink-3);
}
.data dd {
  margin: 0;
}
.updated {
  font-size: 13px;
  color: var(--ink-3);
}
</style>
