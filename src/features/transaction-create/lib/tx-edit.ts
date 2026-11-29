import { body, txKind, txMeta } from '@/shared/lib/transactions'
import { openQuickAdd, type QuickAddRequest } from '@/shared/lib/quick-add'
import { openReconcileEdit } from '@/shared/lib/reconcile-request'

import { adjustmentOf } from './reconcile-edit'
import { txEditRequest } from './quick-request'

/**
 * What «Изменить» does for an operation: the quick form filled with it, the reconcile dialog for a
 * correction («Изменить сверку»), or nothing — with the reason that is true for that very kind.
 */
export type TxEditPlan =
  | { type: 'quick'; request: QuickAddRequest }
  | { type: 'reconcile'; tx: Transaction }
  | { type: 'blocked'; reason: string }

const importedOrigin = (tx: Transaction) => {
  const origin = txMeta(tx).origin
  return typeof origin === 'object' && 'import' in origin
}

/** The i18n key of why this operation is not edited in the quick form. */
function blockedReason(tx: Transaction): string {
  if (importedOrigin(tx)) return 'opCard.cannotEdit.import'
  const kind = txKind(tx)
  switch (kind) {
    case 'trade_spot':
    case 'trade_futures':
      return 'opCard.cannotEdit.trade'
    case 'defi':
      return 'opCard.cannotEdit.defi'
    case 'asset_sell':
      return 'opCard.cannotEdit.assetSell'
    case 'topup': {
      const income = body(tx, 'topup')
      if (income.parts?.length || income.distribution?.length) return 'opCard.cannotEdit.parts'
      return 'opCard.cannotEdit.fields'
    }
    default:
      return 'opCard.cannotEdit.fields'
  }
}

export function txEditPlan(tx: Transaction): TxEditPlan {
  if (adjustmentOf(tx) && !importedOrigin(tx)) return { type: 'reconcile', tx }
  const request = txEditRequest(tx)
  if (request) return { type: 'quick', request }
  return { type: 'blocked', reason: blockedReason(tx) }
}

/** Runs an editable plan: opens the quick form or the reconcile dialog. A blocked plan does nothing. */
export function runTxEdit(plan: TxEditPlan) {
  if (plan.type === 'quick') openQuickAdd(plan.request)
  else if (plan.type === 'reconcile') openReconcileEdit(plan.tx)
}
