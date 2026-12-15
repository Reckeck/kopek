export interface ProductChoiceProps {
  /** The lines' currency: a row shows the last price in it. */
  currency: string
  /** The operation's category: its products come first and a new product is filed under it. */
  categoryId?: string
}
