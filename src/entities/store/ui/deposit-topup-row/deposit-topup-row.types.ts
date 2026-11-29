export interface DepositTopupRowProps {
  /** «Открыт», `YYYY-MM-DD`: the window counts from it; without it the day waits. */
  openedAt: string
  /** The date picker's `id`. */
  id?: string
  disabled?: boolean
}
