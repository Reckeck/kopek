export interface DepositTopupRowProps {
  /** «Открыт», `YYYY-MM-DD`: the window counts from it; without it the day waits. */
  openedAt: string
  /** The date picker's `id`. */
  id?: string
  disabled?: boolean
  /** The deposit's term in months (Q106): the calendar stops at «Закрывается»; unset — no limit. */
  termMonths?: number | null
  /** A message under the day (the window outlasts the term, rule 13). */
  error?: string
}
