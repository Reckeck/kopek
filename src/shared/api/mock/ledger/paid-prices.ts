/**
 * What each line of «Что купили» paid after the discounts (item-discount), as `kopek-money::purchase_items::paid_prices`
 * splits them: a line's own discount off its price, the receipt's split by what the lines paid, rounded to the finest
 * figure (2..8 places) and the remainder on the largest line, so the parts add up to the receipt's discount exactly.
 */

const places = (raw: string) => raw.split('.')[1]?.length ?? 0

/** What a line paid after its own discount, never below zero. */
export const linePaid = (line: PurchaseItem) => Math.max(0, Number(line.price) - Number(line.discount ?? 0))

/** What each line paid after its own discount and its share of the receipt's, as decimal strings. */
export function paidPrices(items: readonly PurchaseItem[], discount: string | null | undefined): string[] {
  const own = items.map(linePaid)
  const lines = own.reduce((sum, paid) => sum + paid, 0)
  const off = Number(discount ?? 0)
  const figures = [...items.flatMap((line) => [line.price, line.discount ?? '']), discount ?? '']
  const dp = Math.min(8, Math.max(2, ...figures.map(places)))
  const scale = 10 ** dp
  const show = (units: number) => (units / scale).toFixed(dp).replace(/\.?0+$/, '') || '0'
  if (!(off > 0)) return own.map((paid) => show(Math.round(paid * scale)))
  if (off >= lines) return own.map(() => '0')
  const shares = own.map((paid) => Math.round(((off * paid) / lines) * scale))
  const largest = own.reduce((best, paid, index) => (paid > own[best] ? index : best), 0)
  shares[largest] += Math.round(off * scale) - shares.reduce((sum, share) => sum + share, 0)
  return own.map((paid, index) => show(Math.round(paid * scale) - shares[index]))
}

/** The total of the lines: what they paid less the receipt's discount. */
export const itemsTotal = (meta: Pick<TxMeta, 'items' | 'items_discount'>) =>
  Math.max(0, (meta.items ?? []).reduce((sum, line) => sum + linePaid(line), 0) - Number(meta.items_discount ?? 0))
