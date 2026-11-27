import type { Component } from 'vue'

/**
 * What the picker holds, as the string a native input would:
 * `date` → `2026-10-14`, `datetime` → `2026-10-14T09:30`, `month` → `2026-10`.
 */
export type DateTimePickerMode = 'date' | 'datetime' | 'month'

export interface DateTimePickerProps {
  mode?: DateTimePickerMode
  /** Shown while empty. */
  placeholder?: string
  /** No `Clear`: the field always has a value. */
  required?: boolean
  /** Red border, as for a field with an error under it. */
  invalid?: boolean
  disabled?: boolean
  /** Earliest and latest allowed value, in the same format as the model. */
  min?: string
  max?: string
  /** A pill that is as wide as its text (a chip in a row of chips) instead of a full-width field. */
  chip?: boolean
  /** A line of a form card: this name on the left, the value and `›` on the right (board 851634 «Срок возврата»). */
  rowLabel?: string
  /** A chip's mark instead of the calendar (board 849307: the bell of «Вернуть до…»). */
  icon?: Component
  /** A chip's own text for a picked value («Вернуть до 1 декабря»); the value itself when not given. */
  label?: string
}
