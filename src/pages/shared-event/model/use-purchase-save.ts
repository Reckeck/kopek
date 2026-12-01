import { useMutation } from '@tanstack/vue-query'
import { type Ref, watch } from 'vue'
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

/** What the first call of a new purchase wrote, kept so that a retry of the save changes it instead of adding it again. */
interface Created {
  eventId: string
  purchaseId: string
  newItemId: string
}

const purchaseIds = (view: SharedEventView | null) =>
  new Set(view?.event.items.flatMap((item) => item.purchases.map((entry) => entry.id)) ?? [])

/**
 * «Добавить» / «Сохранить» of «Покупка»: the purchase (`add_shared_purchase` / `update_shared_purchase`), then how its
 * item is shared (`set_shared_item_split`). «Отменить» takes a new purchase back, with the item it made.
 * A failed second call leaves the purchase written: the next save (until the dialog closes) updates it, not adds again.
 */
export function usePurchaseSave(before: () => SharedEventView | null, onSaved: () => void, open?: Ref<boolean>) {
  const { t } = useI18n()
  const sync = useEventSync()
  let created: Created | null = null
  if (open)
    watch(open, (isOpen) => {
      if (!isOpen) created = null
    })
  return useMutation({
    mutationFn: async ({ eventId, purchaseId, draft, split, rename }: PurchaseSave): Promise<Saved> => {
      const old = before()
      const retry = created?.eventId === eventId ? created : null
      if (rename)
        await call('update_shared_item', { input: { event_id: eventId, item_id: rename.itemId, item: rename.item } })
      const savedId = purchaseId || retry?.purchaseId || ''
      const view = savedId
        ? await call<SharedEventView>('update_shared_purchase', {
            input: {
              event_id: eventId,
              purchase_id: savedId,
              purchase: retry?.newItemId ? { ...draft, item_id: retry.newItemId } : draft,
            },
          })
        : await call<SharedEventView>('add_shared_purchase', { input: { event_id: eventId, purchase: draft } })
      const known = new Set(old?.event.items.map((item) => item.id) ?? [])
      const newItemId =
        retry?.newItemId ?? (draft.item_id ? '' : (view.event.items.find((item) => !known.has(item.id))?.id ?? ''))
      const itemId = draft.item_id ?? newItemId
      const had = purchaseIds(old)
      const added = savedId || ([...purchaseIds(view)].find((id) => !had.has(id)) ?? '')
      if (!purchaseId) created = { eventId, purchaseId: added, newItemId }
      const final = itemId
        ? await call<SharedEventView>('set_shared_item_split', { input: { event_id: eventId, item_id: itemId, split } })
        : view
      return { view: final, purchaseId: purchaseId ? '' : added, newItemId }
    },
    onSuccess: () => {
      created = null
      onSaved()
    },
    onSettled: () => {
      void sync()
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
