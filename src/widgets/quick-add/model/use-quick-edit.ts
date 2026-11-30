import { type Ref, computed, ref } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'

import { type QuickFormState, editedInput, useQuickUpdate } from '@/features/transaction-create'
import { call } from '@/shared/api/ipc'
import { TX_PROPERTY_LINKS_KEY } from '@/shared/api/queries'
import type { QuickAddRequest } from '@/shared/lib/quick-add'
import { txId, txMeta } from '@/shared/lib/transactions'
import { txDetailsTx } from '@/shared/lib/tx-details'

import type { QuickMore } from '../lib/quick-more'

/**
 * «Изменить операцию» (board 466664): the quick form filled with a stored operation. Saving replaces
 * it (`update_transaction` with the loaded version as `base`) and goes back to its card. While the
 * wallets stay as they were, the operation keeps its own assets, not the wallets' default one.
 */
export function useQuickEdit(form: Ref<QuickFormState>, more: Ref<QuickMore>, close: () => void) {
  const queryClient = useQueryClient()
  const request = ref<QuickAddRequest | null>(null)
  /** The property the edited operation is linked to, read on opening: «Отменить» links it back. */
  const baseProperty = ref<string | null>(null)
  const base = computed(() => request.value?.edit ?? null)
  /** A transfer or move of an income's distribution (B8): its sum and accounts change only through «Изменить раскладку». */
  const linked = computed(() => Boolean(base.value && txMeta(base.value).income_ref))
  /** Its wallets (or the parent of `ownMoney`) stay on offer in the pickers even when they hold sub-accounts now. */
  const keptWallets = computed(() =>
    [request.value?.storeId, request.value?.toStoreId].filter((id): id is string => Boolean(id)),
  )

  const update = useQuickUpdate((tx) => {
    if (txDetailsTx.value && txId(txDetailsTx.value) === txId(tx)) txDetailsTx.value = tx
    close()
  })

  /** Opening: remember what is edited; the property link lives outside the operation, so it is read. */
  async function start(next: QuickAddRequest | null) {
    // A parent's own money moved out (Q61) and a repeat keep their wallets on offer like an edit does; nothing to load.
    request.value = next?.edit || next?.ownMoney || next?.repeat ? next : null
    baseProperty.value = null
    const tx = next?.edit
    if (!tx) return
    const links = await queryClient.fetchQuery({
      queryKey: TX_PROPERTY_LINKS_KEY,
      queryFn: () => call<TxProperty[]>('tx_property_links'),
    })
    const link = links.find((row) => row.tx_id === txId(tx))
    if (request.value?.edit === tx) baseProperty.value = link?.property_id ?? null
    if (link && request.value?.edit === tx && !more.value.propertyId)
      more.value = { ...more.value, propertyId: link.property_id }
  }

  function stop() {
    request.value = null
    // A refusal of the last opening is not this one's.
    update.reset()
  }

  /** The operation's own asset while its wallet is the same. */
  const asset = (fallback: AssetRef | null) =>
    request.value?.asset && form.value.storeId === request.value.storeId ? request.value.asset : fallback
  const toAsset = (fallback: AssetRef | null) =>
    request.value?.toAsset && form.value.toStoreId === request.value.toStoreId ? request.value.toAsset : fallback

  function save(input: TransactionInput) {
    const tx = base.value
    if (!tx) return
    update.mutate({ id: txId(tx), transaction: editedInput(input, tx), base: tx, baseProperty: baseProperty.value })
  }

  return {
    base,
    linked,
    keptWallets,
    start,
    stop,
    asset,
    toAsset,
    save,
    pending: update.isPending,
    error: update.error,
  }
}
