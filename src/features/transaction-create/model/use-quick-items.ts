import { type ComputedRef, type Ref, computed, watch } from 'vue'

import { isForeignPayment } from '../lib/foreign-charge'
import {
  emptyItem,
  filledItems,
  itemsForKind,
  leavePaidFirst,
  pickItemsCurrency,
  removeItem,
  withItemsPrice,
} from '../lib/purchase-items'
import type { QuickFormState } from '../lib/quick-form'

/** What the tags read of the price in another currency (`useQuickForeign`). */
export interface ItemsContext {
  /** The amount may be in another currency: any payment but one from cash (W1.5: cash pays from a pocket). */
  offered: ComputedRef<boolean>
  /** The account's own codes, upper case. */
  ownCodes: ComputedRef<string[]>
  /** The amount's currency while there is no price in another one. */
  ownCode: ComputedRef<string>
}

/**
 * «Что купили» of Quick add (purchase-items W1.3–W1.5): keeps the one state consistent — tags that make the price give
 * `amount` their sum, and so do tags while the user left the amount empty, another kind drops them, a price that went away (an account that cannot pay abroad) brings back
 * what was paid. The tags' currency is the price's, else the amount's.
 */
export function useQuickItems(form: Ref<QuickFormState>, context: ItemsContext) {
  watch(
    () => [form.value.items, form.value.itemsDiscount, form.value.itemsDiscountPct],
    () => {
      const next = withItemsPrice(form.value)
      if (next === form.value) return
      form.value.amount = next.amount
      form.value.amountFromItems = next.amountFromItems
    },
    { deep: true },
  )
  watch(
    () => form.value.kind,
    () => {
      const next = itemsForKind(form.value)
      if (next !== form.value) form.value = next
    },
  )
  watch(
    () => form.value.priceCode,
    (code) => {
      if (!code && form.value.paidFirst) form.value = withItemsPrice(leavePaidFirst(form.value))
    },
  )

  const shown = computed(() => form.value.kind === 'payment' && form.value.items.length > 0)
  /** The tags' one currency: the price's, else the amount's. Cash keeps its pocket's. */
  const code = computed({
    get: () => (form.value.priceCode ? form.value.priceCode.toUpperCase() : context.ownCode.value),
    set: (next: string) => {
      if (next.toUpperCase() !== code.value) form.value = pickItemsCurrency(form.value, next, context.ownCodes.value)
    },
  })
  /** The charge is on top: the user started from what was paid and the tags in another currency make the price. */
  const paidFirst = computed(() => form.value.paidFirst && isForeignPayment(form.value))

  /** A line without a name yet, for a bare price (W1.1); its index. */
  function add() {
    form.value.items = [...filledItems(form.value.items), emptyItem()]
    return form.value.items.length - 1
  }
  /** A line left with neither a name nor a price goes. */
  function prune() {
    const empty = form.value.items.findIndex((item) => !filledItems([item]).length)
    if (empty >= 0) remove(empty)
  }
  function remove(index: number) {
    form.value = removeItem(form.value, index)
  }
  return { shown, code, fixed: computed(() => !context.offered.value), paidFirst, add, prune, remove }
}

export type QuickItems = ReturnType<typeof useQuickItems>
