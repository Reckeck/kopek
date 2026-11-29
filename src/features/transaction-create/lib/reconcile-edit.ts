import { decimalCmp } from '@/shared/lib/decimal'
import { body, txKind, txMeta } from '@/shared/lib/transactions'

import { COMMON, identOf, reconcileDiff } from './reconcile'

/** The adjustment a «Изменить сверку» edits; `null` for any other operation. */
export function adjustmentOf(tx: Transaction): AdjustmentTx | null {
  return txKind(tx) === 'adjustment' ? body(tx, 'adjustment') : null
}

const sameAsset = (left: AssetRef, right: AssetRef) => left.symbol.toLowerCase() === right.symbol.toLowerCase()

/** The adjustment as the input the core saves: its date, note and links kept, every line at the balance it set. */
export function adjustmentInput(
  tx: Transaction,
  lines: AdjustmentLine[] = adjustmentOf(tx)?.lines ?? [],
): TransactionInput {
  const meta = txMeta(tx)
  const common: TxCommonInput = {
    ...COMMON,
    timestamp: meta.timestamp,
    comment: meta.comment,
    flow_id: meta.flow_id,
    contact_id: meta.contact_id,
  }
  const store = adjustmentOf(tx)?.store_id ?? ''
  return {
    type: 'adjustment',
    common,
    store_id: store,
    lines: lines.map((line) => ({ asset: identOf(line.asset), actual: line.after })),
  }
}

/** What saving «Изменить сверку» does: replace the adjustment, or delete it when nothing differs any more. */
export type ReconcileEditPlan =
  | { action: 'update'; id: string; base: Transaction; input: TransactionInput; restore: TransactionInput }
  | { action: 'delete'; id: string; restore: TransactionInput }

/**
 * The plan for the adjustment `tx` when the balance of `line`'s asset is now `actual`. `line.before` is the ledger
 * balance without this adjustment. Other assets of the same adjustment keep their balances; with no difference left
 * and no other asset the adjustment is deleted.
 */
export function reconcileEditPlan(
  tx: Transaction,
  line: Pick<AdjustmentLine, 'asset' | 'before'>,
  actual: string,
): ReconcileEditPlan {
  const own = adjustmentOf(tx)
  const id = txMeta(tx).id
  const restore = adjustmentInput(tx)
  const others = (own?.lines ?? []).filter((other) => !sameAsset(other.asset, line.asset))
  const diff = reconcileDiff(line.before, actual)
  const same = diff === null || decimalCmp(diff, '0') === 0
  if (same && others.length === 0) return { action: 'delete', id, restore }
  const kept = (own?.lines ?? []).flatMap((other): AdjustmentLine[] => {
    if (!sameAsset(other.asset, line.asset)) return [other]
    return same ? [] : [{ ...other, after: actual }]
  })
  return { action: 'update', id, base: tx, input: adjustmentInput(tx, kept), restore }
}

/** The balance a reconcile edit opens with: what this adjustment set for `symbol` (the first asset when none). */
export function adjustmentAfter(tx: Transaction, symbol: string): string {
  const lines = adjustmentOf(tx)?.lines ?? []
  const own = lines.find((line) => line.asset.symbol.toLowerCase() === symbol.toLowerCase()) ?? lines[0]
  return own?.after ?? ''
}
