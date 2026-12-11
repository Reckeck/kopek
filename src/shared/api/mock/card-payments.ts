/** The payments the mock derives from the card purchases for spending (card-fx D13): never stored in
 * `mockTransactions`, read only by the answers that sum spending (the conversion report, the cost of one payment, the budget and reports).
 * The conversion report leaves a refund out, as the core's does (`cardPaymentsOf`); the budget subtracts it. */

import { cardStoreId, allEvents } from './commands-crypto-operations'
import { derivedPayment, effectiveOf } from './card-purchases'
import { cardSpending } from './card-spending'

export function cardPaymentsOf(): Transaction[] {
  return allEvents()
    .filter((event) => effectiveOf(event)?.purchase.state !== 'refund')
    .flatMap((event) => derivedPayment(event, cardStoreId()) ?? [])
}

cardSpending.read = () =>
  allEvents().flatMap((event) => {
    const tx = derivedPayment(event, cardStoreId())
    return tx ? [{ tx, refund: effectiveOf(event)?.purchase.state === 'refund' }] : []
  })
