import { useEventListener } from '@vueuse/core'
import { useQueryClient } from '@tanstack/vue-query'
import { watch } from 'vue'

import { BANK_KEYS } from '@/entities/bank-op'
import { call } from '@/shared/api/ipc'
import { usePlatform } from '@/shared/lib/platform'

/**
 * Brings what the phone captured into the open vault: after an unlock and each time the app comes back to the front
 * (the user may also return from the system settings, so the access is read again). Only Android has anything to bring.
 * A failure is quiet: the queue stays on the phone and the next return tries again; Settings show what waits.
 */
export function useBankCollect(unlocked: () => boolean) {
  const queryClient = useQueryClient()
  const { isAndroid } = usePlatform()
  async function collect() {
    if (!isAndroid.value || !unlocked()) return
    await call('collect_bank_push').catch(() => null)
    void queryClient.invalidateQueries({ queryKey: BANK_KEYS.inbox })
    void queryClient.invalidateQueries({ queryKey: BANK_KEYS.state })
  }
  watch([unlocked, isAndroid], () => void collect(), { immediate: true })
  useEventListener(document, 'visibilitychange', () => {
    if (document.visibilityState === 'visible') void collect()
  })
}
