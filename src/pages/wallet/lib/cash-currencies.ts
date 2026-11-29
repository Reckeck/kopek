import { txLegs } from '@/shared/lib/transactions'

/** One currency row of the cash wallet: how much of it lies there, and what that is worth in the base currency. */
export interface CashCurrencyRow {
  code: string
  quantity: string
  valueBase: number
}

/** The breakdown of «Наличные»: the currencies it holds, biggest first, and the ones spent to zero («Архив»). */
export interface CashBreakdown {
  held: CashCurrencyRow[]
  archived: string[]
}

/**
 * Cash is one wallet with money in any fiat (owner, 27.11); its rows come from what it holds (`subtree_positions`, so
 * the pockets of an older vault fold into their currency), and a currency it once had but holds no more goes to the
 * archive — `used` are the currencies of its operations. The core lets cash hold only fiat, so every asset is a currency.
 */
export function cashBreakdown(positions: StorePosition[], used: string[]): CashBreakdown {
  const byCode = new Map<string, CashCurrencyRow>()
  for (const position of positions) {
    if (Number(position.quantity) === 0) continue
    const code = position.asset.symbol.toUpperCase()
    const row = byCode.get(code)
    const quantity = row ? String(Number(row.quantity) + Number(position.quantity)) : position.quantity
    byCode.set(code, { code, quantity, valueBase: (row?.valueBase ?? 0) + Number(position.value_base) })
  }
  const held = [...byCode.values()].sort((left, right) => right.valueBase - left.valueBase)
  const archived = [...new Set(used.map((code) => code.toUpperCase()))].filter((code) => !byCode.has(code)).sort()
  return { held, archived }
}

/** The currencies the operations move on the given wallets (the cash wallet and its old pockets). */
export function usedCurrencies(transactions: Transaction[], storeIds: string[]): string[] {
  const stores = new Set(storeIds)
  const codes = transactions.flatMap((tx) =>
    txLegs(tx)
      .filter((leg) => stores.has(leg.store_id))
      .map((leg) => leg.asset.symbol.toUpperCase()),
  )
  return [...new Set(codes)]
}
