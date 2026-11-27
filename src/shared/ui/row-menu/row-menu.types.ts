import type { ActionSheetProps } from '@/shared/ui/action-menu'
import type { UiActionSource } from '@/shared/ui/context-menu'

export interface RowMenuProps {
  /** The row's actions: the same list as its «⋯» or its card; a function is called only when the menu opens. */
  actions: UiActionSource
  /** On touch: the head of the sheet a long press raises (what the actions act on). */
  sheet?: Omit<ActionSheetProps, 'actions'>
  /** No menu at all (the native one stays off too). */
  disabled?: boolean
}
