import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { BANK_KEYS } from '@/entities/bank-op'
import { call } from '@/shared/api/ipc'
import { txId } from '@/shared/lib/transactions'

/** What the user does with the notifications besides booking them: link to what is already recorded, skip, the banks, the cards, delete everything. */
export function useBankActions() {
  const queryClient = useQueryClient()
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: BANK_KEYS.inbox })
    void queryClient.invalidateQueries({ queryKey: BANK_KEYS.state })
  }

  /** The review deletes the text: the undo gives back the one the row had. */
  const reopen = (entry: unknown, detach: boolean) => {
    const { item } = entry as BankInboxEntry
    return call('reopen_bank_item', { input: { id: item.id, text: item.text, detach } })
  }

  const link = useMutation({
    mutationFn: (entry: BankInboxEntry) => {
      if (!entry.recorded) return Promise.reject(new Error('nothing to link'))
      return call('attach_bank_item', { input: { id: entry.item.id, tx_id: txId(entry.recorded) } })
    },
    onSettled: refresh,
    meta: {
      success: 'bankPush.linked',
      error: 'bankPush.linkFailed',
      undo: (_data: unknown, entry: unknown) => reopen(entry, true),
    },
  })
  const ignore = useMutation({
    mutationFn: (entry: BankInboxEntry) => call('ignore_bank_item', { input: { id: entry.item.id } }),
    onSettled: refresh,
    meta: {
      success: 'bankPush.ignored',
      error: 'bankPush.ignoreFailed',
      undo: (_data: unknown, entry: unknown) => reopen(entry, false),
    },
  })
  const setBanks = useMutation({
    mutationFn: async (input: SetBankPushInput) => {
      await call('set_bank_push', { input })
      // Android asks once by itself; a refusal only leaves the app without its reminder.
      if (input.banks.length > 0 && input.review_notice)
        await call('notification_permission', { request: true }).catch(() => null)
    },
    onSettled: refresh,
    meta: { success: 'settings.saved', error: 'settings.saveFailed' },
  })
  const openAccess = useMutation({
    mutationFn: () => call('open_bank_push_settings'),
    onSettled: refresh,
    meta: { error: 'bankPush.access.openFailed', silent: 'the system settings open over the app' },
  })
  const setCard = useMutation({
    mutationFn: (input: SetBankCardInput) => call('set_bank_card', { input }),
    onSettled: refresh,
    meta: { success: 'settings.saved', error: 'settings.saveFailed' },
  })
  const wipe = useMutation({
    mutationFn: () => call('wipe_bank_push'),
    onSettled: refresh,
    meta: { success: 'bankPush.wipe.done', error: 'bankPush.wipe.failed' },
  })
  return { link, ignore, setBanks, openAccess, setCard, wipe }
}
