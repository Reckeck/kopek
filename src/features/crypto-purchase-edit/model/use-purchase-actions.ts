import { useI18n } from 'vue-i18n'
import { useQueryClient } from '@tanstack/vue-query'
import { Pencil, RotateCcw, ShoppingBag, Trash2 } from 'lucide-vue-next'

import { cryptoOperationQuery } from '@/entities/crypto-tx'
import { notify } from '@/shared/lib/notify'
import type { UiAction } from '@/shared/ui/context-menu'

import { purchaseOffer } from '../lib/purchase-offer'
import { purchaseDetail, purchaseFormOpen } from './purchase-request'
import { usePurchaseSave } from './use-purchase-save'

/**
 * The purchase actions of an operation, one list for its card and its row's menu: «Прикрепить покупку…» or «Изменить
 * покупку…», and «Убрать покупку» (or «Отменить правки» over a purchase the card described) with «Отменить» in the toast.
 * Each reads the operation afresh first: a row does not know what is attached, and the form must open on what is there now.
 */
export function useCryptoPurchaseActions() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const save = usePurchaseSave()

  const read = (id: string) => queryClient.fetchQuery({ ...cryptoOperationQuery(id), staleTime: 0 })

  async function edit(id: string) {
    try {
      const detail = await read(id)
      if (!detail.purchase && !detail.can_attach) {
        notify.info('cryptoPurchase.cannotAttach')
        return
      }
      purchaseDetail.value = detail
      purchaseFormOpen.value = true
    } catch (error) {
      notify.error(error)
    }
  }

  async function drop(id: string) {
    try {
      const { attached } = await read(id)
      if (attached) save.mutate({ eventId: id, attached: { before: attached, after: null } })
    } catch (error) {
      notify.error(error)
    }
  }

  return (row: CryptoOpRow, detail?: CryptoOperationDetail): UiAction[] => {
    const offer = purchaseOffer(row, detail)
    const list: UiAction[] = []
    if (offer.edit) {
      list.push({
        id: 'purchase-edit',
        label: t(offer.edit === 'attach' ? 'cryptoPurchase.attach' : 'cryptoPurchase.change'),
        icon: offer.edit === 'attach' ? ShoppingBag : Pencil,
        run: () => void edit(row.id),
      })
    }
    if (offer.drop) {
      list.push({
        id: 'purchase-drop',
        label: t(offer.drop === 'remove' ? 'cryptoPurchase.remove' : 'cryptoPurchase.reset'),
        icon: offer.drop === 'remove' ? Trash2 : RotateCcw,
        destructive: offer.drop === 'remove',
        separated: offer.drop === 'remove',
        run: () => void drop(row.id),
      })
    }
    return list
  }
}
