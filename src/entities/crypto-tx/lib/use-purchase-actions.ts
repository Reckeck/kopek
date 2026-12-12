import type { UiAction } from '@/shared/ui/context-menu'
import { useCopyAmountAction, useOpenAction } from '@/shared/ui/row-menu'

import { purchaseFigure } from './purchase-figure'

/**
 * The menu of a card purchase's row: open its card, copy its amount. A purchase is not a vault record: nothing to edit
 * or delete here (purchases-journal J2). The same list on the row itself and in a list's one menu for all its rows.
 */
export function usePurchaseActions() {
  const openAction = useOpenAction()
  const copyAmount = useCopyAmountAction()
  return (purchase: CardPurchaseRow, open: (id: string) => void): UiAction[] => {
    const figure = purchaseFigure(purchase)
    return [
      openAction(() => open(purchase.event_id)),
      { ...copyAmount(figure.main?.amount ?? 0, { currency: figure.main?.currency }), hidden: !figure.main },
    ]
  }
}
