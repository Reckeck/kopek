import { useMutation } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'

import { useEventSync } from './use-shared-event'

export interface PurchaseSave {
  eventId: string
  /** The purchase being changed; empty for a new one. */
  purchaseId: string
  draft: SharedPurchaseDraft
  split: ItemSplit
  /** What the toast names. */
  title: string
  /** A new title for the purchase's item (`update_shared_item`). */
  rename?: { itemId: string; item: SharedItemDraft; before: SharedItemDraft }
  /** A changed purchase as it was, for «Отменить». */
  previous?: { itemId: string; draft: SharedPurchaseDraft; split: ItemSplit }
}

interface Saved {
  view: SharedEventView
  /** What a new purchase made, for «Отменить». */
  purchaseId: string
  newItemId: string
}

const purchaseIds = (view: SharedEventView | null) =>
  new Set(view?.event.items.flatMap((item) => item.purchases.map((entry) => entry.id)) ?? [])

/**
 * «Добавить» / «Сохранить» of «Покупка»: the purchase (`add_shared_purchase` / `update_shared_purchase`), then how its
 * item is shared (`set_shared_item_split`). «Отменить» takes a new purchase back, with the item it made.
 */
export function usePurchaseSave(before: () => SharedEventView | null, onSaved: () => void) {
  const { t } = useI18n()
  const sync = useEventSync()
  return useMutation({
    mutationFn: async ({ eventId, purchaseId, draft, split, rename }: PurchaseSave): Promise<Saved> => {
      const old = before()
      if (rename)
        await call('update_shared_item', { input: { event_id: eventId, item_id: rename.itemId, item: rename.item } })
      const view = purchaseId
        ? await call<SharedEventView>('update_shared_purchase', {
            input: { event_id: eventId, purchase_id: purchaseId, purchase: draft },
          })
        : await call<SharedEventView>('add_shared_purchase', { input: { event_id: eventId, purchase: draft } })
      const known = new Set(old?.event.items.map((item) => item.id) ?? [])
      const newItemId = draft.item_id ? '' : (view.event.items.find((item) => !known.has(item.id))?.id ?? '')
      const itemId = draft.item_id ?? newItemId
      const had = purchaseIds(old)
      const added = purchaseId ? '' : ([...purchaseIds(view)].find((id) => !had.has(id)) ?? '')
      const final = itemId
        ? await call<SharedEventView>('set_shared_item_split', { input: { event_id: eventId, item_id: itemId, split } })
        : view
      return { view: final, purchaseId: added, newItemId }
    },
    onSuccess: () => {
      sync()
      onSaved()
    },
    meta: {
      error: 'eventScreen.purchase.failed',
      success: (_data, vars) => {
        const save = vars as PurchaseSave
        return t(save.purchaseId ? 'eventScreen.purchase.updated' : 'eventScreen.purchase.added', { title: save.title })
      },
      undo: async (data, vars) => {
        const saved = data as Saved
        const { eventId, purchaseId, previous, rename } = vars as PurchaseSave
        if (rename)
          await call('update_shared_item', {
            input: { event_id: eventId, item_id: rename.itemId, item: rename.before },
          })
        if (purchaseId && previous) {
          await call('update_shared_purchase', {
            input: { event_id: eventId, purchase_id: purchaseId, purchase: previous.draft },
          })
          await call('set_shared_item_split', {
            input: { event_id: eventId, item_id: previous.itemId, split: previous.split },
          })
        }
        sync()
        if (!saved.purchaseId) return
        await call('delete_shared_purchase', { input: { event_id: eventId, purchase_id: saved.purchaseId } })
        if (saved.newItemId)
          await call('delete_shared_item', { input: { event_id: eventId, item_id: saved.newItemId } })
      },
    },
  })
}
