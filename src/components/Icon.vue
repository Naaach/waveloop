<script setup lang="ts">
defineProps<{ name: string }>()
</script>

<template>
  <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <template v-if="name === 'play'"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor" stroke="none" /></template>
    <template v-else-if="name === 'pause'"><rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none" /><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none" /></template>
    <template v-else-if="name === 'loop'"><path d="M17 2l4 4-4 4" /><path d="M3 11v-1a4 4 0 0 1 4-4h14" /><path d="M7 22l-4-4 4-4" /><path d="M21 13v1a4 4 0 0 1-4 4H3" /></template>
    <template v-else-if="name === 'toA'"><path d="M6 5v14" /><path d="M18 6l-8 6 8 6V6z" /></template>
    <template v-else-if="name === 'back'"><path d="M15 18l-6-6 6-6" /></template>
    <template v-else-if="name === 'plus'"><path d="M12 5v14M5 12h14" /></template>
    <template v-else-if="name === 'minus'"><path d="M5 12h14" /></template>
    <template v-else-if="name === 'fitLoop'"><path d="M4 8V5h3M20 8V5h-3M4 16v3h3M20 16v3h-3" /><path d="M9 12h6" /></template>
    <template v-else-if="name === 'fitAll'"><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" /></template>
    <template v-else-if="name === 'follow'"><path d="M12 3v18" /><path d="M5 9l-3 3 3 3M19 9l3 3-3 3" /></template>
    <template v-else-if="name === 'save'"><path d="M12 5v14M5 12h14" /></template>
    <template v-else-if="name === 'download'"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></template>
    <template v-else-if="name === 'upload'"><path d="M12 20V9M7 14l5-5 5 5M5 4h14" /></template>
    <template v-else-if="name === 'trash'"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></template>
    <template v-else-if="name === 'music'"><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></template>
    <template v-else-if="name === 'more'"><circle cx="5" cy="12" r="1.3" fill="currentColor" /><circle cx="12" cy="12" r="1.3" fill="currentColor" /><circle cx="19" cy="12" r="1.3" fill="currentColor" /></template>
    <template v-else-if="name === 'edit'"><path d="M4 20h4L19 9l-4-4L4 16v4z" /></template>
    <template v-else-if="name === 'up'"><path d="M6 15l6-6 6 6" /></template>
    <template v-else-if="name === 'down'"><path d="M6 9l6 6 6-6" /></template>
    <template v-else-if="name === 'reset'"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></template>
    <template v-else-if="name === 'close'"><path d="M6 6l12 12M18 6L6 18" /></template>
  </svg>
</template>
