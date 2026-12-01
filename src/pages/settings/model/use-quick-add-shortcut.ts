import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation, useQuery } from '@tanstack/vue-query'

import { call, parseError } from '@/shared/api/ipc'
import { codeErrorMessage } from '@/shared/lib/vault-error'
import { useSettingsStore } from '@/shared/store/settings'

/** The global «+ Операция» key: whether the platform has global keys at all, and the change of the combination. */
export function useQuickAddShortcut() {
  const { t } = useI18n()
  const settings = useSettingsStore()

  /** Wayland gives apps no global keys: there the compositor binds a key to a command. */
  const support = useQuery({
    queryKey: ['shortcut-support'],
    queryFn: () => call<ShortcutSupport>('get_shortcut_support'),
  })
  const save = useMutation({
    mutationFn: (shortcut: string | null) => settings.setQuickAddShortcut(shortcut),
    meta: {
      success: (_data, shortcut) => t(shortcut ? 'quickAdd.shortcutSaved' : 'quickAdd.shortcutOff'),
      silent: 'a refusal (a taken combination) is written under the field',
    },
  })
  const refusal = computed(() => {
    if (!save.error.value) return ''
    const error = parseError(save.error.value)
    if (error.code === 'SHORTCUT_FAILED') return t('quickAdd.shortcutTaken')
    return codeErrorMessage(error, t)
  })
  return { support, save, refusal }
}
