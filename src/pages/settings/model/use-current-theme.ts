import { useQuery } from '@tanstack/vue-query'
import { computed } from 'vue'

import { loadCustomThemes } from '@/entities/custom-theme'
import { resolveTheme } from '@/shared/lib/theme'
import { useSettingsStore } from '@/shared/store/settings'

/** The key the appearance dialog and its delete/import share for the stored custom themes. */
export const CUSTOM_THEMES_KEY = ['custom-themes'] as const

/**
 * The theme in force right now (the mode, the slot of the mode and the system colour scheme) and, when it is a custom
 * one, its stored entry: what the theme editor starts from (CE1) and what the «Тема» row names.
 */
export function useCurrentTheme() {
  const settings = useSettingsStore()
  const entries = useQuery({ queryKey: CUSTOM_THEMES_KEY, queryFn: loadCustomThemes })
  const theme = computed(() =>
    resolveTheme(
      {
        preference: settings.theme,
        themeId: settings.themeId,
        themeLightId: settings.themeLightId,
        themeDarkId: settings.themeDarkId,
      },
      window.matchMedia('(prefers-color-scheme: dark)').matches,
    ),
  )
  const entry = computed(() => entries.data.value?.find((item) => item.id === theme.value.id))
  return { theme, entry }
}
