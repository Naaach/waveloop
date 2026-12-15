<script setup lang="ts">
import { useRouter } from 'vue-router'
import { ChevronLeft } from 'lucide-vue-next'
import { m } from '../i18n'
defineProps<{ title: string }>()
const router = useRouter()
function back() {
  if (window.history.state?.back) router.back()
  else router.push('/')
}
</script>

<template>
  <header class="head">
    <button class="flat back" :aria-label="m.common.back" @click="back"><ChevronLeft /> {{ m.common.back }}</button>
    <h1 class="title">{{ title }}</h1>
  </header>
</template>

<style scoped>
.head {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: max(6px, env(safe-area-inset-top));
  margin-bottom: 22px;
}
.back {
  align-self: flex-start;
  margin-left: -10px;
}
.title {
  margin: 0;
  font-size: 30px;
  font-weight: 700;
  font-variation-settings: 'wdth' 122;
  letter-spacing: -0.01em;
  line-height: 1.1;
}
</style>
