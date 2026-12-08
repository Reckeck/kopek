import type { FieldSize } from '@/shared/ui/control-size'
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
  /** The shared control scale for the field and the chip: `default` 40 px in a form, `sm` 32 px in a filter bar or a table row. */
  size?: FieldSize
  /** A line of a form card: this name on the left, the value and `›` on the right (board 851634 «Срок возврата»). */
  rowLabel?: string
  /** A line under the value of a row («через 12 мес.» under the day a deposit closes, Q95). */
  rowHint?: string
  /** Days (`2026-11-05`) the calendar shows but does not let pick, each titled `disabledNote` («уже записано»). */
  disabledDays?: string[]
  disabledNote?: string
  /** Quick picks above the calendar («3 мес.», «12 мес.»): a tap sets the value and closes it. */
  presets?: DateTimePreset[]
  /** A chip's mark instead of the calendar (board 849307: the bell of «Вернуть до…»). */
  icon?: Component
  /** A chip's own text for a picked value («Вернуть до 1 декабря»); the value itself when not given. */
  label?: string
}

/** One quick pick of the calendar: its text and the value it sets. */
export interface DateTimePreset {
  label: string
  value: string
}
