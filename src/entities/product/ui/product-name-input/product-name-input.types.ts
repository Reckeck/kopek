export interface ProductNameInputProps {
  id?: string
  /** The line's price currency: rows show the last price in it. */
  currency: string
  /** The operation's category: its products rank first and a new product is filed under it. */
  categoryId?: string
  placeholder?: string
  ariaLabel?: string
  maxlength?: number
}
