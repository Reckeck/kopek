import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { BANK_KEYS } from '@/entities/bank-op'
import { call } from '@/shared/api/ipc'

/** What the user does with the notifications besides booking them: skip, the banks, the cards, delete everything. */
export function useBankActions() {
  const queryClient = useQueryClient()
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: BANK_KEYS.inbox })
    void queryClient.invalidateQueries({ queryKey: BANK_KEYS.state })
  }

  const ignore = useMutation({
    mutationFn: (entry: BankInboxEntry) => call('ignore_bank_item', { input: { id: entry.item.id } }),
    onSettled: refresh,
    meta: {
      success: 'bankPush.ignored',
      error: 'bankPush.ignoreFailed',
      // The review deleted the text: the undo gives back the one the row had.
      undo: (_data: unknown, entry: unknown) => {
        const { item } = entry as BankInboxEntry
        return call('reopen_bank_item', { input: { id: item.id, text: item.text } })
      },
    },
  })
  const setBanks = useMutation({
    mutationFn: (input: SetBankPushInput) => call('set_bank_push', { input }),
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
  return { ignore, setBanks, openAccess, setCard, wipe }
}
