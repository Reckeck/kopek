import { periodMonths } from '@/entities/operation-period'
import { revertInput } from '@/features/transaction-create'
import { txMeta } from '@/shared/lib/transactions'

/** Only an income or an expense has a period (core P1). */
export const hasPeriodSection = (tx: Transaction) => 'payment' in tx || 'topup' in tx

/**
 * The stored income or expense as an input with `period` and `spread` put in its place (none drops them): what
 * «Изменить период» sends to `update_transaction`, and with the stored ones what its «Отменить» sends back. Everything
 * else is written as stored (`revertInput`). `null` for the other kinds.
 */
export function periodInput(tx: Transaction, period: OpPeriod | null, spread: Spread | null): TransactionInput | null {
  const input = hasPeriodSection(tx) ? revertInput(tx, null) : null
  if (!input) return null
  const { period: _period, spread: _spread, ...common } = input.common
  return {
    ...input,
    common: {
      ...common,
      ...(period ? { period } : {}),
      ...(period && spread && periodMonths(period).length > 1 ? { spread } : {}),
    },
  }
}

/**
 * The spread the picker starts a new period with (P8): the stored one while the period is the same; for another
 * period over several months the stored mode with shares the core derives afresh (`even`, `by_days`); a manual
 * spread or a one-month period starts without one.
 */
export function spreadFor(stored: Transaction, period: OpPeriod | null): Spread | null {
  const meta = txMeta(stored)
  if (!period || periodMonths(period).length < 2 || !meta.spread) return null
  const same = meta.period && meta.period.start === period.start && meta.period.end === period.end
  if (same) return meta.spread
  return meta.spread.mode === 'manual' ? null : { mode: meta.spread.mode, shares: [] }
}
