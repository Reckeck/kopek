import type { MonthRange } from '@/shared/lib/period'

export interface PeriodPickerProps {
  /** What `Reset` returns to: the tab's own default period. */
  defaultRange: MonthRange
  /** The trigger's width on a wide screen, as on the canvas (170px). */
  triggerClass?: string
  /**
   * `field` (default): ‹ an outline field ›. `chip`: a round chip with a calendar mark and no arrows,
   * the month without the current year (Operations filter chips, board 438602).
   */
  look?: 'field' | 'chip'
}
