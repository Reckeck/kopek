export interface MonthPickerProps {
  /** The trigger's text: the shown month as the screen names it («Ноябрь 2026»). */
  label: string
  /** The sheet's heading on a phone and the trigger's accessible name. */
  title: string
  /** The earliest and the latest month offered, `YYYY-MM`; months outside are off. */
  min?: string
  max?: string
}
