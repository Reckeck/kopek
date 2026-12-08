import type { FieldSize } from '@/shared/ui/control-size'
import type { Component } from 'vue'

/** One item of an `OptionPicker`: what is stored, what is shown, an optional line under it. */
export interface PickerOption {
  value: string
  label: string
  hint?: string
  /** A round icon badge before the label (the rule editor's pickers, boards 484185 and 484522). */
  icon?: Component
  /** A heading the item sits under; items of one group come one after another. */
  group?: string
}

export interface OptionPickerProps {
  options: PickerOption[]
  /** The panel's title (the sheet's heading on a phone, the popover's name on a desktop). */
  title: string
  placeholder?: string
  invalid?: boolean
  disabled?: boolean
  /** A search field above the list; on by default once the list is longer than `SEARCH_FROM`. */
  searchable?: boolean
  /** `field`: an outline field; `row`: a list row — `label` on the left, the value and `›` on the right; `chip`: a pill. */
  variant?: 'field' | 'row' | 'chip'
  /** The shared control scale for a `field` and a `chip`: `default` 40 px in a form, `sm` 32 px in a filter bar or a table row. */
  size?: FieldSize
  /** The icon before the label of a `chip`. */
  icon?: Component
  /** The row's name (`row` only). */
  label?: string
}
