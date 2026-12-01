// check-ui-ignore invalidate-all: a wipe clears a whole module out of the vault — wallets, capital,
// history and the protection level all read differently afterwards
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'
import { textOf } from '@/shared/lib/notify'

const PREVIEW_KEY = ['crypto-wipe-preview']

/**
 * The token the vault accepts as «yes, wipe it» (`WIPE_CONFIRM` in `usecases/cryptotrack/wipe.rs`). The user types a
 * word in their own language and this is what travels, so neither an empty call nor a mis-click wipes anything.
 */
export const WIPE_TOKEN = 'WIPE'

/** What a wipe would take (asked while the confirmation is open), and the wipe itself. */
export function useCryptoWipe(enabled: () => boolean) {
  const { t } = useI18n()
  const queryClient = useQueryClient()

  const preview = useQuery({
    queryKey: PREVIEW_KEY,
    queryFn: () => call<CryptoWipePreview>('crypto_wipe_preview'),
    enabled,
    gcTime: 0,
  })

  const wipe = useMutation({
    mutationFn: () =>
      call<CryptoWipeReport>('crypto_wipe_module', { input: { confirm: WIPE_TOKEN } satisfies CryptoWipeInput }),
    // Everything on screen was counted with the module in it.
    onSettled: () => queryClient.invalidateQueries(),
    meta: {
      // No undo: the wipe cannot be taken back, only restored from the copy it made first.
      success: (data) => ({ text: textOf('cryptoTrack.wipe.done'), description: outcome(data as CryptoWipeReport) }),
      error: 'cryptoTrack.wipe.failed',
    },
  })

  /** What the wipe did, in one line: the wallets it archived and the copy it left. */
  function outcome(report: CryptoWipeReport): string {
    const archived = t('cryptoTrack.wipe.doneWallets', report.wallets.length)
    return report.backup ? `${archived} · ${t('cryptoTrack.wipe.doneBackup', { name: report.backup })}` : archived
  }

  return { preview, wipe }
}
