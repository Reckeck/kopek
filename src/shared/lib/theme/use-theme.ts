import { watch } from 'vue'

import { i18n } from '@/shared/config/i18n'
import { notify } from '@/shared/lib/notify'
import { useSettingsStore } from '@/shared/store/settings'

import { getTheme, isBuiltinTheme } from './registry'

/** Loads the stored custom themes into the registry and lists them; may reject (unreadable index). */
export type LoadThemes = () => Promise<Pick<ThemeEntry, 'id' | 'name'>[]>

const SLOTS = [
  ['theme_id', 'themeId'],
  ['theme_light_id', 'themeLightId'],
  ['theme_dark_id', 'themeDarkId'],
] as const

/**
 * Startup fallback (CF2, CF4): once the app settings are here, the custom themes of this device are loaded
 * (the registry only learns them from `load`). A stored custom id that is missing, unparsable, has validation
 * errors or fails the blocking 3:1 contrast is cleared, so Default of the stored mode shows, and one notice
 * names the theme. An unreadable index fails every stored custom id the same way. The app never starts unreadable.
 */
export function useThemeFallback(load: LoadThemes): void {
  const settingsStore = useSettingsStore()
  const stop = watch(
    () => settingsStore.app,
    async (app) => {
      if (!app) return
      stop()
      const stored = SLOTS.map(([field, getter]) => ({ field, id: settingsStore[getter] })).filter(
        (slot): slot is { field: (typeof SLOTS)[number][0]; id: string } => !!slot.id && !isBuiltinTheme(slot.id),
      )
      if (stored.length === 0) return
      const entries = await load().catch(() => [])
      const failed = stored.filter((slot) => !getTheme(slot.id))
      if (failed.length === 0) return
      const patch: Partial<UpdateAppSettingsInput> = {}
      for (const slot of failed) patch[slot.field] = ''
      for (const id of new Set(failed.map((slot) => slot.id))) {
        const name = entries.find((entry) => entry.id === id)?.name ?? id
        notify.warning(i18n.global.t('themePicker.loadFailed', { name }))
      }
      await settingsStore.updateApp(patch).catch(() => undefined)
    },
    { immediate: true },
  )
}
