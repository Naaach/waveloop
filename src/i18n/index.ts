import { computed, watch } from 'vue'
import { settings } from '../stores/settings'
import { es, type Messages } from './es'
import { en } from './en'

export type Locale = 'es' | 'en'
export const LOCALES: { code: Locale; label: string }[] = [
  { code: 'es', label: 'Español' },
  { code: 'en', label: 'English' },
]
const all: Record<Locale, Messages> = { es, en }

/** Textos del idioma actual. En plantillas: `m.library.add`; en código: `m.value.library.add`. */
export const m = computed(() => all[settings.locale] ?? es)
/** Acceso sin reactividad, para avisos y confirmaciones desde la lógica. */
export const t = () => m.value

watch(
  () => settings.locale,
  (l) => {
    document.documentElement.lang = l
  },
  { immediate: true },
)
