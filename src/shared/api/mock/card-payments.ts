/** The payments the mock derives from the card purchases for spending (card-fx D13): never stored in
 * `mockTransactions`, read only by the answers that sum spending (the conversion report, the cost of one payment).
 * A refund is not among them: the conversion report leaves it out as the core's does. */

import { cardStoreId, allEvents } from './commands-crypto-operations'
import { derivedPayment, effectiveOf } from './card-purchases'

export function cardPaymentsOf(): Transaction[] {
  return allEvents()
    .filter((event) => effectiveOf(event)?.purchase.state !== 'refund')
    .flatMap((event) => derivedPayment(event, cardStoreId()) ?? [])
}
