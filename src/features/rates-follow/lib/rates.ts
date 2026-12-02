/** The two groups of «Курсы» (owner, 27.11): fiat currencies, then coins (only with the crypto module on). */
export type RateGroup = 'fiat' | 'crypto'

/** One followed rate: the code and, when the cache has it, what it is worth in the base and its day change. */
export interface RateRow {
  code: string
  /** Base units one unit buys; null without a rate yet. */
  inBase: string | null
  /** Units of this currency one base unit buys: read when one unit is worth less than one base unit. */
  perBase: string | null
  /** Change against a day earlier, percent; null when unknown. */
  changePct: string | null
  /** When the rate was taken; null without one. */
  updatedAt: string | null
}

/**
 * Which group a followed code is in: a row the table marks as a coin, else the catalog's coins (a coin may have no
 * price yet). Fiat codes always win: `usdt` sits in the crypto catalog, `usd` never does.
 */
export function groupOf(code: string, table: FxTable | undefined, coins: ReadonlySet<string>): RateGroup {
  const row = table?.rows.find((entry) => entry.currency === code)
  if (row) return row.crypto ? 'crypto' : 'fiat'
  return coins.has(code) ? 'crypto' : 'fiat'
}

/** The followed codes in their order, each with its rate; the base reads 1. */
export function rateRows(codes: readonly string[], table: FxTable | undefined): RateRow[] {
  return codes.map((code) => {
    if (table && code === table.base) return { code, inBase: '1', perBase: '1', changePct: null, updatedAt: null }
    const row = table?.rows.find((entry) => entry.currency === code)
    return {
      code,
      inBase: row?.in_base ?? null,
      perBase: row?.per_base ?? null,
      changePct: row?.change_pct ?? null,
      updatedAt: row?.updated_at ?? null,
    }
  })
}

/** The newest moment any rate of the list was taken, or null. */
export function newestRate(rows: readonly RateRow[]): string | null {
  return rows.reduce<string | null>(
    (best, row) => (row.updatedAt && (!best || row.updatedAt > best) ? row.updatedAt : best),
    null,
  )
}

/**
 * The whole followed list after one code of a group moves by `step` places among its group: the other group keeps
 * its places, so the user's one order (it ranks the conversions under an amount) changes only where they asked.
 */
export function moveInGroup(
  codes: readonly string[],
  code: string,
  step: number,
  inGroup: (code: string) => boolean,
): string[] {
  const slots = codes.flatMap((entry, index) => (inGroup(entry) ? [index] : []))
  const group = slots.map((index) => codes[index])
  const from = group.indexOf(code)
  const to = from + step
  if (from < 0 || to < 0 || to >= group.length) return [...codes]
  const [moved] = group.splice(from, 1)
  group.splice(to, 0, moved)
  const next = [...codes]
  slots.forEach((slot, position) => {
    next[slot] = group[position]
  })
  return next
}

/** «USD, EUR, BTC»: the first codes of the list for a settings row, with «+N» past `max`. */
export function ratesSummary(codes: readonly string[], max = 3): string {
  const shown = codes.slice(0, max).map((code) => code.toUpperCase())
  const rest = codes.length - shown.length
  return rest > 0 ? `${shown.join(', ')} +${rest}` : shown.join(', ')
}

/** A cheap currency reads the other way round («1 $ = 95,24 ₽»): a rate below one base unit says little. */
export function readsInverted(row: RateRow): boolean {
  return row.inBase !== null && row.perBase !== null && Number(row.inBase) < 1
}
