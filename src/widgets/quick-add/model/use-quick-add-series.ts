import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useCategories } from '@/shared/api/queries'
import { notify } from '@/shared/lib/notify'
import { txId } from '@/shared/lib/transactions'
import { openTxDetails } from '@/shared/lib/tx-details'

import { savedText } from '../lib/saved-text'
import { invalidateVaultData } from '@/shared/lib/vault-data'

/** How a save ends: close (Enter), the next one (Ctrl Enter), the next one linked into a chain (Ctrl Alt Enter, Q78). */
export type QuickSaveMode = 'close' | 'next' | 'link'

/**
 * What happens after a save. `Add` closes the form and the toast offers `Undo`; `Save and add
 * another` (Ctrl Enter) leaves the form open on the same wallet, category and date, counting
 * the series; its toast offers `Open` and `Undo`. `Save and link` (Ctrl Alt Enter) opens the next one as «Повторить» of
 * the saved one (`linked`), and that next one, once saved, joins the saved one's chain (`link_transactions`).
 */
export function useQuickAddSeries(handlers: {
  close: () => void
  next: () => unknown
  linked: (tx: Transaction) => unknown
}) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const categories = useCategories()

  /** Operations saved in this series; the title says the next one's number. */
  const series = ref(0)
  /** How the save under way ends. */
  let mode: QuickSaveMode = 'close'
  /** The operation the next save joins in a chain (after a «save and link»). */
  const linkTo = ref('')
  const invalidate = () => {
    void invalidateVaultData(queryClient)
  }

  const undo = useMutation({
    // A purchase saved with its cashback line goes with it, as one action.
    // One made from a bank notification puts the notification back, with the text the save deleted.
    mutationFn: async (saved: { id: string; booked?: CashbackBooked; bank?: BankInboxEntry }) => {
      if (saved.booked) await call('undo_cashback_booking', { booked: saved.booked })
      else await call('delete_transaction', { id: saved.id })
      if (saved.bank)
        await call('reopen_bank_item', { input: { id: saved.bank.item.id, text: saved.bank.item.text, detach: false } })
    },
    onSuccess: invalidate,
    meta: { success: 'toast.undone', error: 'tx.deleteFailed' },
  })
  const link = useMutation({
    mutationFn: (ids: string[]) => call<string>('link_transactions', { input: { ids, flow_id: null } }),
    onSuccess: invalidate,
    meta: { error: 'quickAdd.linkFailed', silent: 'a part of the save: the saved operation has its own toast' },
  })

  /** Say which button the coming save came from. */
  function intend(how: QuickSaveMode) {
    mode = how
  }

  function saved(tx: Transaction, booked?: CashbackBooked, bank?: BankInboxEntry) {
    if (linkTo.value) link.mutate([linkTo.value, txId(tx)])
    linkTo.value = mode === 'link' ? txId(tx) : ''
    const text = savedText(tx, categories.data.value, t)
    const cancel = { label: t('actions.undo'), onClick: () => undo.mutate({ id: txId(tx), booked, bank }) }
    if (mode === 'close') {
      notify.success(text, { action: cancel })
      handlers.close()
      return
    }
    series.value += 1
    notify.success(text, {
      description: t(mode === 'link' ? 'quickAdd.linkNext' : 'quickAdd.kept'),
      action: { label: t('actions.open'), onClick: () => openTxDetails(tx) },
      cancel,
    })
    if (mode === 'link') handlers.linked(tx)
    else handlers.next()
  }

  function reset() {
    series.value = 0
    mode = 'close'
    linkTo.value = ''
  }

  return { series, linkTo, intend, saved, reset }
}
