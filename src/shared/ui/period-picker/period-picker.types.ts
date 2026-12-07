import type { MonthRange } from '@/shared/lib/period'
import type { FieldSize } from '@/shared/ui/control-size'

export interface PeriodPickerProps {
  /** What `Reset` returns to: the tab's own default period. */
  defaultRange: MonthRange
  /** The trigger's width on a wide screen, as on the canvas (170px). */
  triggerClass?: string
  /**
   * `field` (default): ‹ an outline field ›. `chip`: a round chip with a calendar mark and no arrows,
   * the month without the current year (Operations filter chips, board 438602). `title`: the month and
   * year as a heading, no mark, no arrows (the calendar's «Ноябрь 2026», board 375046).
   */
  look?: 'field' | 'chip' | 'title'
  /** The trigger's height on the control scale: `sm` in a filter bar, `default` (40 px) in a form. A phone is always `default`. */
  size?: FieldSize
  /** A fixed trigger text instead of the period (the filter's dashed «Даты» beside its quick chips). */
  label?: string
}
