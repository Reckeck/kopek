export interface ReceiptRateLineProps {
  /** The paid amount and the paid asset's symbol. */
  paid: string
  symbol: string
  receiptAmount: string
  receiptCurrency: string
  /** The operation's moment, for the market rate of that day. */
  at: string
}
