import type { Router } from 'vue-router'

import { cryptoOpInline } from '@/shared/lib/crypto-op-card'
import { withViewTransition } from '@/shared/lib/motion'
import { type TxListSource, openTxDetails, txCardInline } from '@/shared/lib/tx-details'

/** The card's address lands a moment after the click: the panel's new picture is taken once the route has changed. */
const ROUTE_WAIT_MS = 300

function routeChanged(router: Router): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer)
      stop()
      resolve()
    }
    const stop = router.afterEach(done)
    const timer = setTimeout(done, ROUTE_WAIT_MS)
  })
}

/** Open the card of a card purchase where the host shows its operations: its panel, as a panel transition, or the sheet. */
export function openFeedPurchase(open: (id: string) => Promise<void>, id: string) {
  if (!cryptoOpInline.value) void open(id)
  else void withViewTransition(() => open(id), 'panel')
}

/**
 * Open a row's card: in the host page's panel, as a panel transition (the page's own selection cross-fades into the
 * card), or in the shell's sheet when no page claimed the card. ‹ › in the card step through `rows`, read afresh: rows the feed loads later join the card's list.
 */
export function openFeedCard(router: Router, tx: Transaction, rows: TxListSource) {
  if (!txCardInline.value) {
    openTxDetails(tx, rows)
    return
  }
  void withViewTransition(() => {
    const changed = routeChanged(router)
    openTxDetails(tx, rows)
    return changed
  }, 'panel')
}
