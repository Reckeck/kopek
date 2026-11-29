import { body, txDebt, txKind, txMeta } from '@/shared/lib/transactions'

/** One debt operation with a person, from my side: a positive change is more owed to me. */
export interface DebtMove {
  /** RFC 3339. */
  at: string
  effect: DebtEffect
  /** The amount in the base currency; `null` when the operation carries no price for it. */
  value: number | null
  /** How the balance moves: lend and repay raise what they owe me, borrow and collect lower it. */
  change: number
  /** The operation's id: a numbered mark of the chart opens its card. */
  id?: string
}

const SIGN: Record<DebtEffect, 1 | -1> = { lend: 1, repay: 1, borrow: -1, collect: -1 }

/** The transfer's amount in the base currency: its own when it is the base, else by the stamped base price. */
function baseValue(transfer: TransferTx, base: string): number | null {
  const amount = Number(transfer.amount)
  if (transfer.asset.symbol.toLowerCase() === base.toLowerCase()) return amount
  const price = transfer.price.price_base
  return price === null ? null : amount * Number(price)
}

/** The debt transfers among `txs`, oldest first. */
export function debtMoves(txs: readonly Transaction[], base: string): DebtMove[] {
  return txs
    .flatMap((tx) => {
      const effect = txDebt(tx)
      if (!effect || txKind(tx) !== 'transfer') return []
      const value = baseValue(body(tx, 'transfer'), base)
      return [{ at: txMeta(tx).timestamp, effect, value, change: SIGN[effect] * (value ?? 0), id: txMeta(tx).id }]
    })
    .sort((left, right) => left.at.localeCompare(right.at))
}

/** «За всё время» (board 858478): how often and how much I lent, and how many days a loan took to come back. */
export interface DebtStats {
  lentCount: number
  lentSum: number
  /** Average days from a loan to the return that closed it, `null` with no return yet. */
  returnDays: number | null
}

const DAY_MS = 86_400_000

/**
 * Loans are paid back first in, first out: each return closes the oldest open loans, and the days are weighted by
 * the amount each closed.
 */
export function debtStats(moves: readonly DebtMove[]): DebtStats {
  const open: Array<{ at: number; left: number }> = []
  let lentCount = 0
  let lentSum = 0
  let weighted = 0
  let returned = 0
  for (const move of moves) {
    const value = move.value ?? 0
    if (move.effect === 'lend') {
      lentCount += 1
      lentSum += value
      open.push({ at: Date.parse(move.at), left: value })
      continue
    }
    if (move.effect !== 'collect') continue
    let rest = value
    while (rest > 0 && open.length) {
      const loan = open[0] as { at: number; left: number }
      const part = Math.min(rest, loan.left)
      weighted += part * Math.max(0, (Date.parse(move.at) - loan.at) / DAY_MS)
      returned += part
      rest -= part
      loan.left -= part
      if (loan.left <= 0.005) open.shift()
    }
  }
  return { lentCount, lentSum, returnDays: returned > 0 ? Math.round(weighted / returned) : null }
}
