<script setup lang="ts">
import { computed } from 'vue'
import { settings } from '../stores/settings'
import PageHeader from '../components/PageHeader.vue'
import SiteFooter from '../components/SiteFooter.vue'
import { m } from '../i18n'

/** Cada fila: combinaciones de teclas (cada una, una lista de teclas) y qué hace. */
type Row = { keys: string[][]; what: string }
const groups = computed<{ title: string; rows: Row[] }[]>(() => {
  const S = m.value.shortcuts
  const k = S.keys
  return [
    {
      title: S.play,
      rows: [
        { keys: [[k.space]], what: S.playPause },
        { keys: [['←'], ['→']], what: S.skip(settings.skipSeconds) },
        { keys: [[k.shift, '←'], [k.shift, '→']], what: S.skip1 },
        { keys: [[k.enter]], what: S.toA },
      ],
    },
    {
      title: S.loop,
      rows: [
        { keys: [['I']], what: S.setA },
        { keys: [['O']], what: S.setB },
        { keys: [['L']], what: S.repeat },
        { keys: [[k.alt, '←'], [k.alt, '→']], what: S.nudge },
      ],
    },
    {
      title: S.speed,
      rows: [
        { keys: [['↓'], ['↑']], what: S.speed1 },
        { keys: [[k.shift, '↓'], [k.shift, '↑']], what: S.speed5 },
        { keys: [['['], [']']], what: S.brackets },
        { keys: [['0']], what: S.speed100 },
      ],
    },
    {
      title: S.view,
      rows: [
        { keys: [['+'], ['−']], what: S.zoom },
        { keys: [['Z']], what: S.fitLoop },
        { keys: [[k.shift, 'Z']], what: S.fitAll },
        { keys: [['?']], what: S.help },
      ],
    },
  ]
})
</script>

<template>
  <div class="page">
    <PageHeader :title="m.shortcuts.title" />
    <p class="lead">{{ m.shortcuts.lead }}</p>

    <section v-for="g in groups" :key="g.title" class="group">
      <h2>{{ g.title }}</h2>
      <dl>
        <div v-for="(r, i) in g.rows" :key="i" class="row">
          <dt>
            <template v-for="(combo, ci) in r.keys" :key="ci">
              <span v-if="ci > 0" class="or">{{ m.shortcuts.or }}</span>
              <span class="combo">
                <template v-for="(k, ki) in combo" :key="ki">
                  <span v-if="ki > 0" class="plus">+</span>
                  <kbd :class="{ wide: k.length > 2 }">{{ k }}</kbd>
                </template>
              </span>
            </template>
          </dt>
          <dd>{{ r.what }}</dd>
        </div>
      </dl>
    </section>

    <div class="two">
      <section class="group">
        <h2>{{ m.shortcuts.mouse }}</h2>
        <dl>
          <div v-for="r in m.shortcuts.mouseRows" :key="r[0]" class="row text">
            <dt>{{ r[0] }}</dt>
            <dd>{{ r[1] }}</dd>
          </div>
        </dl>
      </section>
      <section class="group">
        <h2>{{ m.shortcuts.touch }}</h2>
        <dl>
          <div v-for="r in m.shortcuts.touchRows" :key="r[0]" class="row text">
            <dt>{{ r[0] }}</dt>
            <dd>{{ r[1] }}</dd>
          </div>
        </dl>
      </section>
    </div>

    <p class="note">
      {{ m.shortcuts.pedal }} <RouterLink to="/ajustes">{{ m.shortcuts.pedalLink }}</RouterLink>.
    </p>
    <SiteFooter />
  </div>
</template>

<style scoped>
.page {
  max-width: 820px;
  margin: 0 auto;
  padding: 0 18px;
}
.lead {
  margin: -8px 0 26px;
  color: var(--ink-2);
}
.group {
  margin-bottom: 28px;
}
h2 {
  margin: 0 0 10px;
  font-size: 17px;
  font-weight: 650;
  font-variation-settings: 'wdth' 114;
}
dl {
  margin: 0;
  border-top: 1px solid var(--plate-line);
}
.row {
  display: grid;
  grid-template-columns: minmax(170px, 260px) 1fr;
  align-items: center;
  gap: 8px 20px;
  padding: 10px 0;
  border-bottom: 1px solid var(--plate-line);
}
dt {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
dd {
  margin: 0;
  color: var(--ink-2);
}
.row.text dt {
  color: var(--ink);
  font-weight: 560;
}
.combo {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.or,
.plus {
  font-size: 12px;
  color: var(--ink-3);
}
/* Tecla dibujada como las del aparato */
kbd {
  display: inline-grid;
  place-items: center;
  min-width: 30px;
  height: 30px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid var(--key-edge);
  background: linear-gradient(var(--key-top), var(--key-bottom));
  box-shadow: 0 2px 0 var(--key-depth), inset 0 1px 0 var(--shell-light);
  color: var(--key-ink);
  font-family: var(--font);
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 2px;
}
kbd.wide {
  font-size: 12px;
  font-variation-settings: 'wdth' 108;
}
.two {
  display: grid;
  gap: 0 28px;
}
@media (min-width: 760px) {
  .two {
    grid-template-columns: 1fr 1fr;
  }
  .two .row {
    grid-template-columns: 1fr;
    gap: 2px;
  }
}
@media (max-width: 520px) {
  .row {
    grid-template-columns: 1fr;
    gap: 6px;
  }
}
.note {
  color: var(--ink-3);
  font-size: 14px;
  max-width: 64ch;
}
.note a {
  color: var(--ink-2);
}
</style>
