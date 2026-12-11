import { computed, ref, watch } from 'vue'

import { detectLocalePreference, i18n, loadLocale, persistLocale, resolveLocale } from '@/shared/config/i18n'
import type { LocalePreference, ResolvedLocale } from '@/shared/config/i18n'
import { useSettingsStore } from '@/shared/store/settings'

/**
 * The concrete locale the UI is currently rendering in.
 *
 * Lives at module scope so that plain formatter helpers (`formatMoney`,
 * `formatDate`, …) can read it without prop-drilling. Because they read it
 * while a template renders, the dependency is tracked and every number/date
 * in the UI re-formats the moment the language changes.
 */
export const activeLocale = ref<ResolvedLocale>(resolveLocale(detectLocalePreference()))

/** Counts the calls of `applyLocale`: a language whose messages arrive after a newer choice must not replace it. */
let latestApply = 0

/** Push a preference into vue-i18n and the shared `activeLocale` ref, once its messages are loaded. The last call wins. */
export async function applyLocale(pref: LocalePreference): Promise<ResolvedLocale> {
  const resolved = resolveLocale(pref)
  const turn = ++latestApply
  await loadLocale(resolved)
  if (turn !== latestApply) return activeLocale.value
  activeLocale.value = resolved
  i18n.global.locale.value = resolved
  // Hyphenation and the screen reader's voice follow the page language.
  document.documentElement.lang = resolved
  return resolved
}

/**
 * Change the language immediately and persist it to the app settings.
 *
 * The app config is the source of truth, but localStorage is written too so a
 * cold start shows the right language before the settings file has been read —
 * and before any vault is unlocked.
 */
export async function setLocalePreference(pref: LocalePreference): Promise<void> {
  persistLocale(pref)
  await applyLocale(pref)

  const settingsStore = useSettingsStore()
  if (settingsStore.app) {
    await settingsStore.updateApp({ locale: pref })
  }
}

/**
 * Keeps vue-i18n, `activeLocale` and localStorage in sync with the app-level
 * language preference. Call once from `App.vue`, mirroring `useTheme()`.
 */
export function useLocale() {
  const settingsStore = useSettingsStore()

  const preference = computed<LocalePreference>(() => settingsStore.app?.locale ?? detectLocalePreference())

  watch(
    preference,
    (pref) => {
      void applyLocale(pref)
      persistLocale(pref)
    },
    { immediate: true },
  )

  return { preference, activeLocale }
}
