export interface DepositCloseRowProps {
  /** «Открыт», `YYYY-MM-DD`: the term counts from it; without it the row waits. */
  openedAt: string
  /** The picker's `id`. */
  id?: string
  /** Red, as for a field with an error under it. */
  invalid?: boolean
}
