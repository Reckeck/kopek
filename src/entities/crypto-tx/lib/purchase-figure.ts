/** What a purchase's row says in figures: money spent has a minus, a refund a plus. */
export interface PurchaseFigure {
  /** The shop's price in its currency (card-fx D7); the value the budget counts when there is no price. */
  main: { amount: string; currency: string } | null
  /** What the budget counts for it, when that is in another currency than the price; without a sign. */
  under: { amount: string; currency: string } | null
}

type Figures = Pick<CardPurchaseRow, 'price' | 'price_currency' | 'value' | 'currency' | 'refund'>

const unsigned = (amount: string) => amount.replace(/^-/, '')
const signed = (amount: string, refund: boolean) => (refund ? unsigned(amount) : `-${unsigned(amount)}`)

export function purchaseFigure(row: Figures): PurchaseFigure {
  const price = row.price && row.price_currency ? { amount: row.price, currency: row.price_currency } : null
  const value = row.value ? { amount: row.value, currency: row.currency } : null
  const main = price ?? value
  const apart = price && value && price.currency.toLowerCase() !== value.currency.toLowerCase()
  return {
    main: main && { amount: signed(main.amount, row.refund), currency: main.currency },
    under: apart ? { amount: unsigned(value.amount), currency: value.currency } : null,
  }
}
