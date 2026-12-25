import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

import { CRYPTO_RISKS_KEY } from './keys'

/**
 * «Понятно» on a finding that allows it, and «Показать скрытые» for all of them. The verdict is a vault setting, so it
 * follows the household; `Undo` of a dismissal restores that one finding.
 */
export function useRiskDismiss() {
  const queryClient = useQueryClient()
  const refresh = () => queryClient.invalidateQueries({ queryKey: CRYPTO_RISKS_KEY })
  const dismiss = useMutation({
    mutationFn: (key: string) => call<null>('crypto_dismiss_risk', { input: { key } satisfies CryptoDismissRiskInput }),
    onSuccess: refresh,
    meta: {
      success: 'cryptoRisks.dismissed',
      error: 'cryptoRisks.dismissFailed',
      undo: async (_data: unknown, key: unknown) => {
        await call<null>('crypto_restore_risk', { input: { key: key as string } satisfies CryptoRestoreRiskInput })
        await refresh()
      },
    },
  })
  const restoreAll = useMutation({
    mutationFn: () => call<null>('crypto_restore_risk', { input: {} satisfies CryptoRestoreRiskInput }),
    onSuccess: refresh,
    meta: { success: 'cryptoRisks.shown', error: 'cryptoRisks.dismissFailed' },
  })
  return { dismiss, restoreAll }
}
