export interface PurchaseRowProps {
  purchase: CardPurchaseRow
  /** `compact`: the short row of a card; `default`: the journal's row, taller on a phone. The same as `TransactionRow`. */
  density?: 'default' | 'compact'
  /** The journal's row on a computer opens with the date and time; off under a day header. */
  dated?: boolean
  /** The line ends with the day («Groceries · Invented City · Bybit · today»). */
  dayLast?: boolean
  /** Its card is open beside the list. */
  current?: boolean
  /** Its own right-click menu and hold sheet; off where the list has one menu for all its rows (the journal). */
  menu?: boolean
}
