/** What a pick changes: the category of every picked operation or the wallet they were paid from. */
export type BulkPickKind = 'category' | 'store'

export interface TxBulkBarProps {
  /** The rows on screen: the picked ones are found among them. */
  transactions: Transaction[]
  /** Net of the picked operations in the base currency; `null` until the rates are in. */
  net: { amount: number; partial: boolean } | null
  baseCurrency?: string
}
