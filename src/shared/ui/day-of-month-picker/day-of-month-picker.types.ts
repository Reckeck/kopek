export interface DayOfMonthPickerProps {
  /** `id` of the trigger, so a label points at it. */
  id?: string
  /** The panel's title (the sheet's heading on a phone). */
  title?: string
  /** A failed save marks the field. */
  invalid?: boolean
  /** The field's text in place of «N-е число», when the value is not a day number (Q110 «Последний день»). */
  text?: string
  /** A form field (outlined, full width) next to inputs, in place of a settings row's value. */
  field?: boolean
}
