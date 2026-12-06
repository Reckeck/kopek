export interface TransactionRowProps {
  tx: Transaction
  /** Wallet whose history this is: only its side of the amounts is shown. */
  storeId?: string | null
  /** Fee and spread of this transaction, when it has any. */
  loss?: TxLoss | null
  /** The row opens the details panel: its body becomes a button. */
  openable?: boolean
  /** The row names its date and time: off under a day header, which already does. */
  dated?: boolean
  /** A flat result with no day headers (boards 437954, 409005): the line ends with the day, `Яндекс Go · 17 ноября`. */
  dayLast?: boolean
  /**
   * Picking rows (boards 372546, 373452): a box before the icon, `true` ticked. `null` — not picking.
   */
  selected?: boolean | null
  /** Not picking yet, on a computer: the box shows over the icon on hover (board 373452 note). */
  pickable?: boolean
  /**
   * `compact` — the short row of a card (Home «Recent», a wallet's «Operations»; boards 459404, 386151):
   * `today · Pyaterochka` under the title, no route, no time, no menu column. `default` — the journal's row.
   */
  density?: 'default' | 'compact'
  /** A host's own tag beside the title of a compact row («из ноября»: the month's reading counts it apart). */
  mark?: string
}
