import { useI18n } from 'vue-i18n'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { usePlatform } from '@/shared/lib/platform'

const KEY = ['autostart']

/**
 * Whether the app starts with the system, hidden in the tray (so reminders come after a reboot). A desktop thing:
 * `available` is false on a phone and until the platform is known, and then the row stays out.
 */
export function useAutostart() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const { isDesktop } = usePlatform()

  const state = useQuery({ queryKey: KEY, queryFn: () => call<boolean>('get_autostart'), enabled: isDesktop })
  const change = useMutation({
    mutationFn: (enabled: boolean) => call<boolean>('set_autostart', { enabled }),
    onSuccess: (enabled) => queryClient.setQueryData(KEY, enabled),
    meta: {
      error: 'settings.saveFailed',
      success: (enabled) => t(enabled ? 'notices.autostartOn' : 'notices.autostartOff'),
    },
  })

  return { available: isDesktop, enabled: state, change }
}
