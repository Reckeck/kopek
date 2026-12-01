import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { textOf } from '@/shared/lib/notify'

const LINK_KEY = ['vault-link']

/** The external copy of the unlocked vault: link a new or an existing file, or take the copy off. */
export function useVaultLink() {
  const queryClient = useQueryClient()
  const refresh = () => queryClient.invalidateQueries({ queryKey: LINK_KEY })

  const link = useMutation({
    /** `existing`: replace a file the user picks; otherwise create a new one. */
    mutationFn: (existing: boolean) =>
      call<VaultLinkStatus | null>('link_vault_external', { input: { existing } satisfies LinkVaultInput }),
    onSettled: refresh,
    meta: {
      // A cancelled picker returns null: nothing to report.
      success: (data) =>
        data
          ? { text: textOf('vaultLink.linked'), description: (data as VaultLinkStatus).display_name ?? undefined }
          : '',
      error: 'vaultLink.linkFailed',
    },
  })
  const unlink = useMutation({
    mutationFn: () => call<null>('unlink_vault_external'),
    onSettled: refresh,
    meta: { success: 'vaultLink.unlinked', error: 'vaultLink.unlinkFailed' },
  })
  return { link, unlink }
}
