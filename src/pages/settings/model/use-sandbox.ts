// check-ui-ignore invalidate-all: the sandbox replaces the whole document, so any screen's data may have changed
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { useSandboxOpen } from '@/features/sandbox-open'
import { useSettingsStore } from '@/shared/store/settings'
import { useVaultStore } from '@/shared/store/vault'

/** «Песочница» (board 397954): open it, reset its example, leave it. */
export function useSandbox() {
  const vault = useVaultStore()
  const settings = useSettingsStore()
  const queryClient = useQueryClient()
  const open = useSandboxOpen()
  const reset = useMutation({
    mutationFn: async () => {
      const info = await vault.resetSandbox()
      await settings.loadVault()
      return info
    },
    onSettled: () => queryClient.resetQueries(),
    meta: { success: 'sandbox.resetDone', error: 'sandbox.resetFailed' },
  })
  const exit = useMutation({
    mutationFn: () => vault.closeSandbox(),
    onSuccess: () => queryClient.removeQueries(),
    meta: { success: 'sandbox.closed', error: 'sandbox.closeFailed' },
  })
  return { open, reset, exit }
}
