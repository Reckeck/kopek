import { useMutation } from '@tanstack/vue-query'

import { useSettingsStore } from '@/shared/store/settings'

/** One change of the app settings (theme, language, currency, update checks) from a settings row. */
export function useAppSetting() {
  const settings = useSettingsStore()
  return useMutation({
    mutationFn: (patch: Partial<UpdateAppSettingsInput>) => settings.updateApp(patch),
    meta: { success: 'settings.saved', error: 'settings.saveFailed' },
  })
}
