import type { FieldSize } from '@/shared/ui/control-size'

export interface SelectProps {
  /** The shared control scale: `default` 40 px in a form, `sm` 32 px in a toolbar or a table row. */
  size?: FieldSize
  /** Shown while nothing is picked (and no `SelectItem value=""` stands for «nothing»). */
  placeholder?: string
  disabled?: boolean
  /** Red border and `aria-invalid`, for a field with an error under it. */
  invalid?: boolean
  /** Width of the list: `trigger` (default) matches the field, `auto` fits the longest item. */
  contentWidth?: 'trigger' | 'auto'
}

export interface SelectItemProps {
  value: string
  disabled?: boolean
}
